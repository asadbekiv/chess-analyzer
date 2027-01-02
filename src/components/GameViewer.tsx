"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Color, GameSummary } from "@/lib/chesscom";
import { findBookLine, type BookLine } from "@/lib/book";
import { classifyMove, type MoveClass } from "@/lib/classify";
import { explainMove } from "@/lib/explain";
import { runOnEngines, type Evaluation } from "@/lib/engine";
import { countGame } from "@/lib/games-analyzed";
import {
  isPromotion,
  moveNumber,
  parsePgn,
  tryMove,
  uciToSan,
  type ParsedGame,
  type Ply,
  type Promotion,
} from "@/lib/game";
import { describeTimeControl, formatSpent } from "@/lib/clock";
import { formatScore, winPercent } from "@/lib/analysis";
import { describeWinner } from "@/lib/history";
import { buildPuzzles } from "@/lib/practice";
import { findMoment, type Moment } from "@/lib/report";
import { ARROW_COLOR, Board } from "./Board";
import { AdvantageGraph, GameTable } from "./GameStats";
import { BoardBadge, MOVE_STYLE, MoveBadge } from "./MoveBadge";
import { playMoveSound } from "@/lib/sound";
import { useEvaluations } from "@/lib/use-engine";
import { Paint } from "./Paint";
import { PlayerBar } from "./PlayerBar";
import { MoveList } from "./MoveList";
import { PracticePanel } from "./PracticePanel";
import { PromotionChoice } from "./PromotionChoice";
import { BoardLayout, ResizeHandle } from "./ResizableBoard";
import { SoundToggle } from "./SoundToggle";

/** Strong enough to catch club-level mistakes, quick enough for a whole game. */
const DEPTH = 14;
const YELLOW = "rgba(235, 190, 60, 0.5)";
/** Moves worth explaining. */
const WEAK = new Set<MoveClass>(["inaccuracy", "miss", "mistake", "blunder"]);

interface Props {
  game: GameSummary;
  /** A mistake found by the report, shown before this game is analyzed in full. */
  moment?: Moment;
  /** Whether it's on screen, and so listens to the arrow keys. */
  active: boolean;
  onBack: () => void;
}

export function GameViewer(props: Props) {
  const { game } = props;
  const parsed = useMemo(() => {
    try {
      return parsePgn(game.pgn);
    } catch {
      return null;
    }
  }, [game.pgn]);
  if (!parsed) return <p role="alert">This game&apos;s moves couldn&apos;t be read.</p>;
  return <Viewer {...props} parsed={parsed} />;
}

function Viewer({ game, moment, active, onBack, parsed }: Props & { parsed: ParsedGame }) {
  const { plies, startFen, timeControl, result } = parsed;
  /** Number of the game's moves played; 0 is the starting position. */
  const [at, setAt] = useState(moment?.at ?? 0);
  /** The visitor's own moves from there, and how many are on the board: always at least one. */
  const [tries, setTries] = useState<{ plies: Ply[]; at: number } | null>(null);
  const [picked, setPicked] = useState<{ square: string; fen: string } | null>(null);
  /** A pawn's last step, waiting for the visitor to choose a piece. */
  const [promoting, setPromoting] = useState<{ from: string; to: string; fen: string } | null>(
    null,
  );
  const [orientation, setOrientation] = useState<Color>(game.playerColor ?? "white");
  /** evals[i] is the position after i moves. */
  const [evals, setEvals] = useState<(Evaluation | undefined)[]>([]);
  const [book, setBook] = useState<BookLine>({ length: 0 });
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [practicing, setPracticing] = useState(false);
  const [tab, setTab] = useState<"analysis" | "moves">("analysis");
  const job = useRef<AbortController | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);

  /** What the board steps through: the game, or the game up to `at` and then the tries. */
  const line = useMemo(
    () => (tries ? [...plies.slice(0, at), ...tries.plies] : plies),
    [at, plies, tries],
  );
  const shown = at + (tries?.at ?? 0);
  const last = shown > 0 ? line[shown - 1] : null;
  const position = last?.after ?? startFen;

  /** Steps along `line`. Going back to a position of the game drops the tries. */
  function go(to: number) {
    setPromoting(null);
    if (tries && to > at) setTries({ ...tries, at: to - at });
    else {
      setTries(null);
      setAt(to);
    }
  }

  function play(from: string, to: string, piece?: Promotion): boolean {
    const ply = tryMove(position, from, to, piece);
    if (!ply) return false;
    setPicked(null);
    if (isPromotion(ply) && !piece) {
      setPromoting({ from, to, fen: position });
      return false;
    }
    setPromoting(null);
    if (line[shown]?.uci === ply.uci) go(shown + 1);
    else setTries({ plies: [...line.slice(at, shown), ply], at: shown - at + 1 });
    return true;
  }

  function clickSquare(square: string, piece: string | undefined) {
    const from = picked?.fen === position ? picked.square : undefined;
    if (piece?.startsWith(turn)) setPicked(square === from ? null : { square, fen: position });
    else if (from && !play(from, square)) setPicked(null);
  }

  useEffect(() => {
    if (practicing || !active) return;
    function onKey(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      const to = {
        ArrowLeft: Math.max(0, shown - 1),
        ArrowRight: Math.min(line.length, shown + 1),
        Home: 0,
        End: line.length,
        Escape: at,
      }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      go(to);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => () => job.current?.abort(), []);

  // However the board got to a new position: buttons, keys, the move list or a try.
  const heard = useRef(position);
  useEffect(() => {
    if (heard.current === position) return;
    heard.current = position;
    void playMoveSound(last?.san ?? "");
  }, [position, last]);

  const moves = useMemo(
    () => plies.map((_, i) => classifyMove(plies, evals, i, book.length)),
    [plies, evals, book],
  );

  async function analyze() {
    const controller = new AbortController();
    job.current = controller;
    setRunning(true);
    setError(null);
    setEvals([]);
    setBook(await findBookLine(plies));
    const positions = [startFen, ...plies.map((p) => p.after)].map((fen, i) => ({ fen, i }));
    try {
      await runOnEngines(positions, controller.signal, async (engine, { fen, i }) => {
        const result = await engine.evaluate(fen, DEPTH, 2);
        if (controller.signal.aborted) return;
        setEvals((prev) => {
          const next = [...prev];
          next[i] = result;
          return next;
        });
      });
      if (!controller.signal.aborted) countGame(game.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setRunning(false);
    }
  }

  const checked = evals.filter(Boolean).length;
  const done = checked === plies.length + 1;

  // A try is judged by the positions before and after it. The game's own may not be checked yet.
  const known = tries ? evals.slice(0, at + 1) : evals;
  const { found, failed, retry } = useEvaluations(
    tries ? [position, last!.before].filter((_, i) => !known[shown - i]) : [],
    DEPTH,
  );
  const current = known[shown] ?? (tries ? found[position] : undefined);
  const before = known[shown - 1] ?? (tries ? found[last!.before] : undefined);
  const move = useMemo(() => {
    if (!tries) return moves[shown - 1];
    const around: (Evaluation | undefined)[] = evals.slice(0, Math.min(at + 1, shown - 1));
    around[shown - 1] = before;
    around[shown] = current;
    // Tries aren't the game's opening, even this early.
    return classifyMove(line, around, shown - 1, 0);
  }, [at, before, current, evals, line, moves, shown, tries]);
  const fromReport = !tries && !move && moment?.at === at ? moment : undefined;
  const type: MoveClass | undefined = move?.class ?? fromReport?.judgement;
  const best = fromReport ? fromReport.bestUci : before?.bestMove;
  const better = type && type !== "book" && best !== last?.uci ? best : undefined;
  /** The best answer to a try. */
  const reply = tries ? current?.bestMove : undefined;

  // On phones, what Stockfish says about a try would otherwise be below the screen.
  useEffect(() => {
    if (tries) controls.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [tries, type]);

  const why = useMemo(() => {
    if (fromReport) return fromReport.why;
    if (!last || !type || !WEAK.has(type) || !before || !current) return undefined;
    const color = last.color === "w" ? "white" : "black";
    const whose = !game.playerColor
      ? `${last.color === "w" ? "White" : "Black"}'s`
      : game.playerColor === color
        ? "your"
        : "their";
    return explainMove(last, line[shown - 2], before, current, whose);
  }, [before, current, fromReport, game.playerColor, last, line, shown, type]);

  const highlight = type ? `${MOVE_STYLE[type].color}99` : YELLOW;
  const pickedHere = picked?.fen === position ? picked.square : undefined;
  const highlights = useMemo(
    () => ({
      ...(last && { [last.from]: highlight, [last.to]: highlight }),
      ...(pickedHere && { [pickedHere]: "rgba(235, 190, 60, 0.8)" }),
    }),
    [last, highlight, pickedHere],
  );
  const arrow = tries ? reply : better;
  const arrows = arrow
    ? [{ startSquare: arrow.slice(0, 2), endSquare: arrow.slice(2, 4), color: ARROW_COLOR }]
    : [];

  /** Jumps to a move, bringing the board back if it has scrolled away, as on phones. */
  function jumpTo(to: number) {
    go(to);
    board.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /** Goes to the next move of this kind by this side, wrapping around. */
  function showNext(color: Color, wanted: MoveClass) {
    const matches = plies.flatMap((p, i) =>
      p.color === color[0] && moves[i]?.class === wanted ? [i + 1] : [],
    );
    jumpTo(matches.find((m) => m > at) ?? matches[0] ?? at);
  }

  /** The time a player had left at the position on the board. */
  function clockOf(color: Color): number | undefined {
    if (!plies.some((p) => p.clock !== undefined)) return undefined;
    return plies.slice(0, at).findLast((p) => p.color === color[0])?.clock ?? timeControl?.base;
  }
  const turn = position.split(" ")[1];
  const length = plies.length > 0 ? moveNumber(plies[plies.length - 1]) : 0;
  const winner = useMemo(() => describeWinner(game, result), [game, result]);
  const gameType = [
    game.event,
    game.timeClass && game.timeClass[0].toUpperCase() + game.timeClass.slice(1),
    timeControl && describeTimeControl(timeControl),
  ]
    .filter(Boolean)
    .join(", ");

  const nav = [
    { label: "First move", icon: "M6 5v14M19 5v14L9 12z", to: 0 },
    { label: "Previous move", icon: "M17 5v14L7 12z", to: shown - 1 },
    { label: "Next move", icon: "M7 5v14l10-7z", to: shown + 1 },
    { label: "Last move", icon: "M18 5v14M5 5v14l10-7z", to: line.length },
  ];
  const top: Color = orientation === "white" ? "black" : "white";

  /** The searched player's own mistakes in this game. */
  const puzzles = useMemo(() => {
    if (!done || !game.playerColor) return [];
    const side = game.playerColor[0];
    const moments = plies.flatMap((p, i) => {
      const found = p.color === side ? findMoment(plies, i, evals[i]!, evals[i + 1]!) : undefined;
      return found ? [found] : [];
    });
    return buildPuzzles([{ game, moments }]);
  }, [done, evals, game, plies]);

  if (practicing) {
    return (
      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-6 lg:py-6">
        <PracticePanel
          puzzles={puzzles}
          exitLabel="The game"
          onExit={() => setPracticing(false)}
          onOpenMoment={(_, m) => {
            setPracticing(false);
            go(m.at);
          }}
        />
      </div>
    );
  }

  return (
    <BoardLayout className="lg:h-dvh lg:grid-rows-[minmax(0,1fr)_auto]">
      <div
        ref={board}
        className="mx-auto flex w-full max-w-2xl flex-col gap-2 py-3 sm:px-4 lg:row-span-2 lg:max-w-none lg:pr-9"
      >
        <div className="flex items-center gap-2 px-3 sm:px-0">
          <button
            onClick={onBack}
            className="shrink-0 rounded-lg bg-raised px-3 py-2 text-sm font-semibold"
          >
            ←<span className="max-sm:sr-only"> Back</span>
          </button>
          <p className="min-w-0 flex-1 truncate text-sm text-muted">{gameType}</p>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={() => setOrientation(top)}
              className="flex items-center gap-2 rounded-lg bg-raised px-3 py-2 text-sm font-semibold"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="size-5 text-mark"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M7 20V4M3 8l4-4 4 4M17 4v16M13 16l4 4 4-4" />
              </svg>
              Flip
            </button>
            <SoundToggle />
          </div>
        </div>
        <div className="px-3 sm:px-0">
          <PlayerBar game={game} color={top} clock={clockOf(top)} toMove={turn === top[0]} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <EvalBar evaluation={current} orientation={orientation} />
          <div className="board relative min-w-0 sm:flex-1">
            <Board
              orientation={orientation}
              highlights={highlights}
              options={{
                id: "replay",
                position,
                canDragPiece: ({ piece }) => piece.pieceType.startsWith(turn),
                onPieceDrop: ({ sourceSquare, targetSquare }) =>
                  targetSquare !== null && play(sourceSquare, targetSquare),
                onSquareClick: ({ piece, square }) => clickSquare(square, piece?.pieceType),
                allowDrawingArrows: false,
                animationDurationInMs: 150,
                arrows,
              }}
            />
            {promoting?.fen === position && (
              <PromotionChoice
                square={promoting.to}
                orientation={orientation}
                onChoose={(piece) => play(promoting.from, promoting.to, piece)}
                onCancel={() => setPromoting(null)}
              />
            )}
            {last && type && <BoardBadge square={last.to} type={type} orientation={orientation} />}
            <ResizeHandle />
          </div>
        </div>
        <div className="px-3 sm:px-0">
          <PlayerBar
            game={game}
            color={orientation}
            clock={clockOf(orientation)}
            toMove={turn === orientation[0]}
          />
        </div>
      </div>

      <div
        ref={controls}
        className="max-lg:scroll-mb-[calc(3.25rem+env(safe-area-inset-bottom))] mx-auto flex w-full max-w-2xl lg:max-w-none flex-col gap-2 px-3 pb-3 sm:px-4 lg:col-start-2 lg:row-start-2 lg:flex-col-reverse lg:border-t lg:border-line lg:bg-panel lg:py-3"
      >
        <div className="flex gap-2">
          {nav.map(({ label, icon, to }) => (
            <button
              key={label}
              aria-label={label}
              onClick={() => go(to)}
              disabled={to < 0 || to > line.length || to === shown}
              className="flex-1 rounded-lg bg-raised py-3 hover:bg-soft disabled:opacity-40"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="mx-auto size-5"
                fill="currentColor"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={icon} />
              </svg>
            </button>
          ))}
        </div>
        {tries && (
          <div className="flex items-center gap-3">
            <p className="max-h-16 min-w-0 flex-1 overflow-y-auto text-sm">
              <span className="text-muted">Your moves:</span>{" "}
              {tries.plies.map((ply, i) => (
                <span key={i}>
                  {ply.color === "w" ? `${moveNumber(ply)}. ` : i === 0 && `${moveNumber(ply)}... `}
                  <span className={i === tries.at - 1 ? "font-bold" : "text-muted"}>
                    {ply.san}
                  </span>{" "}
                </span>
              ))}
            </p>
            <button
              onClick={() => go(at)}
              className="shrink-0 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink"
            >
              Back to the game
            </button>
          </div>
        )}
        <p aria-live="polite" className="min-h-10 text-sm">
          {tries && !type && !failed && <span className="text-muted">Checking your move…</span>}
          {tries && !type && failed && (
            <>
              Your move couldn&apos;t be checked.{" "}
              <button onClick={retry} className="font-semibold underline">
                Try again
              </button>
            </>
          )}
          {!tries && !type && last?.spent === undefined && (
            <span className="text-muted">Move a piece to try your own idea.</span>
          )}
          {last && !type && last.spent !== undefined && (
            <>
              <strong>{last.san}</strong> took {formatSpent(last.spent)}.
            </>
          )}
          {last && type && (
            <span className="flex items-center gap-2">
              <MoveBadge type={type} className="size-6 text-xs" />
              <span>
                <strong>{last.san}</strong> is {MOVE_STYLE[type].label}.{why && ` ${why}`}
                {better && (
                  <>
                    {" "}
                    Best was <strong>{uciToSan(last.before, better)}</strong>.
                  </>
                )}
                {reply && (
                  <>
                    {" "}
                    The best reply is <strong>{uciToSan(position, reply)}</strong>.
                  </>
                )}
                {last.spent !== undefined && (
                  <span className="text-muted"> Took {formatSpent(last.spent)}.</span>
                )}
              </span>
            </span>
          )}
          {winner && !tries && at === plies.length && (
            <strong className="mt-1 block">
              Game over: {winner.who}
              {winner.how && ` ${winner.how}`}.
            </strong>
          )}
        </p>
      </div>

      <div className="mx-auto w-full max-w-2xl lg:max-w-none px-3 sm:px-4 lg:col-start-2 lg:row-start-1 lg:flex lg:min-h-0 lg:flex-col lg:bg-panel lg:px-0 lg:[--tile:var(--raised)]">
        <div role="tablist" aria-label="Game details" className="flex shrink-0">
          {(["analysis", "moves"] as const).map((name) => (
            <button
              key={name}
              role="tab"
              id={`tab-${name}`}
              aria-selected={tab === name}
              aria-controls="game-details"
              onClick={() => setTab(name)}
              className={`flex-1 border-b-3 py-3 font-semibold -outline-offset-2 ${tab === name ? "border-mark" : "border-line text-muted hover:text-ink"}`}
            >
              {name === "analysis" ? "Analysis" : "Moves"}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id="game-details"
          aria-labelledby={`tab-${tab}`}
          className="py-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-3"
        >
          <div className="flex min-h-full flex-col gap-3">
            {error && (
              <p role="alert" className="tile text-sm text-blunder">
                {error}
              </p>
            )}
            {tab === "moves" ? (
              <section className="tile">
                <h3 className="text-sm font-bold">{book.name ?? "Every move"}</h3>
                <div className="mt-2">
                  <MoveList plies={plies} moves={moves} at={at} onSelect={go} />
                </div>
              </section>
            ) : (
              <>
                {!done && (
                  <section className="space-y-3">
                    <h3 className="text-xl leading-tight font-bold tracking-tight">
                      {running ? "Checking every move" : "See how well this game was played"}
                    </h3>
                    {running ? (
                      <>
                        <progress
                          aria-label="Analysis progress"
                          className="h-2 w-full accent-mark"
                          value={checked}
                          max={plies.length + 1}
                        />
                        <p className="text-sm">
                          {checked} of {plies.length + 1} positions checked
                        </p>
                      </>
                    ) : (
                      <button
                        onClick={analyze}
                        className="w-full rounded-lg bg-accent px-5 py-3 font-bold text-accent-ink"
                      >
                        Analyze this game
                      </button>
                    )}
                  </section>
                )}
                {done && (
                  <>
                    {winner && (
                      <section className="pb-1">
                        <h3 className="flex flex-wrap items-baseline gap-x-2">
                          <span
                            className={`text-3xl leading-tight font-bold tracking-tight wrap-anywhere ${winner.outcome === "win" ? "text-win" : winner.outcome === "loss" ? "text-blunder" : ""}`}
                          >
                            {winner.who}
                          </span>{" "}
                          <span className="text-lg">
                            {winner.how && `${winner.how} `}
                            <span className="text-muted">
                              after {length} {length === 1 ? "move" : "moves"}
                            </span>
                          </span>
                        </h3>
                        {game.meaning && <p className="text-sm text-muted">{game.meaning}</p>}
                      </section>
                    )}
                    <AdvantageGraph
                      game={game}
                      plies={plies}
                      moves={moves}
                      evals={evals}
                      at={at}
                      onSelect={jumpTo}
                    />
                    <GameTable game={game} plies={plies} moves={moves} onShow={showNext} />
                  </>
                )}
                {puzzles.length > 0 && (
                  <button
                    onClick={() => setPracticing(true)}
                    className="rounded-lg bg-accent px-5 py-3 font-bold text-accent-ink"
                  >
                    Practice {puzzles.length} {puzzles.length === 1 ? "mistake" : "mistakes"}
                  </button>
                )}
                {game.url && (
                  <a
                    href={game.url}
                    target="_blank"
                    rel="noreferrer"
                    className="self-start text-sm underline"
                  >
                    View on Chess.com
                  </a>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </BoardLayout>
  );
}

/** Lies above the board on phones and stands beside it on larger screens. */
function EvalBar({ evaluation, orientation }: { evaluation?: Evaluation; orientation: Color }) {
  const white = evaluation ? winPercent(evaluation.score) : 50;
  const label = evaluation ? formatScore(evaluation.score) : "";
  const direction =
    orientation === "white" ? "flex-row sm:flex-col-reverse" : "flex-row-reverse sm:flex-col";
  return (
    <div className="flex items-center gap-2 px-3 sm:w-9 sm:px-0 sm:flex-col sm:gap-1">
      <div
        aria-hidden
        className={`flex h-3 flex-1 overflow-hidden rounded-sm border border-line sm:h-auto sm:w-4 ${direction} ${evaluation ? "" : "opacity-30"}`}
      >
        <div
          className="h-full w-(--white) shrink-0 transition-[width,height] sm:h-(--white) sm:w-full"
          style={{ "--white": `${white}%` } as React.CSSProperties}
        >
          <Paint color="#f7f7f7" />
        </div>
        <div className="min-h-0 min-w-0 flex-1">
          <Paint color="#26292d" />
        </div>
      </div>
      <span
        aria-label={label ? `Evaluation ${label}` : undefined}
        className="h-4 min-w-9 text-right font-mono text-xs sm:text-center"
      >
        {label}
      </span>
    </div>
  );
}

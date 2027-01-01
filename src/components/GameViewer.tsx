"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Color, GameSummary } from "@/lib/chesscom";
import { findBookLine, type BookLine } from "@/lib/book";
import { classifyMove, type MoveClass } from "@/lib/classify";
import { explainMove } from "@/lib/explain";
import { runOnEngines, type Evaluation } from "@/lib/engine";
import { parsePgn, uciToSan, type ParsedGame } from "@/lib/game";
import { describeTimeControl, formatSpent } from "@/lib/clock";
import { formatScore, winPercent } from "@/lib/analysis";
import { buildPuzzles } from "@/lib/practice";
import { findMoment, type Moment } from "@/lib/report";
import { ARROW_COLOR, Board } from "./Board";
import { AdvantageGraph, MoveCounts, ScoreTiles } from "./GameTiles";
import { BoardBadge, MOVE_STYLE, MoveBadge } from "./MoveBadge";
import { playMoveSound } from "@/lib/sound";
import { Paint } from "./Paint";
import { PlayerBar } from "./PlayerBar";
import { MoveList } from "./MoveList";
import { PracticePanel } from "./PracticePanel";
import { BoardLayout, ResizeHandle } from "./ResizableBoard";
import { SoundToggle } from "./SoundToggle";

/** Strong enough to catch club-level mistakes, quick enough for a whole game. */
const DEPTH = 14;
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
  const { plies, startFen, timeControl } = parsed;
  /** Number of moves played on the board; 0 is the starting position. */
  const [at, setAt] = useState(moment?.at ?? 0);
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

  useEffect(() => {
    if (practicing || !active) return;
    function onKey(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      const step = {
        ArrowLeft: (i: number) => Math.max(0, i - 1),
        ArrowRight: (i: number) => Math.min(plies.length, i + 1),
        Home: () => 0,
        End: () => plies.length,
      }[e.key];
      if (!step) return;
      e.preventDefault();
      setAt(step);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, plies.length, practicing]);

  useEffect(() => () => job.current?.abort(), []);

  // However the board got to a new move: buttons, keys or the move list.
  const heard = useRef(at);
  useEffect(() => {
    if (heard.current === at) return;
    heard.current = at;
    void playMoveSound(at > 0 ? plies[at - 1].san : "");
  }, [at, plies]);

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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setRunning(false);
    }
  }

  const checked = evals.filter(Boolean).length;
  const done = checked === plies.length + 1;
  const last = at > 0 ? plies[at - 1] : null;
  const current = evals[at];
  const move = moves[at - 1];
  const fromReport = !move && moment?.at === at ? moment : undefined;
  const type: MoveClass | undefined = move?.class ?? fromReport?.judgement;
  const best = fromReport ? fromReport.bestUci : evals[at - 1]?.bestMove;
  const better = type && type !== "book" && best !== last?.uci ? best : undefined;

  const why = useMemo(() => {
    const before = evals[at - 1];
    const after = evals[at];
    if (fromReport) return fromReport.why;
    if (!last || !type || !WEAK.has(type) || !before || !after) return undefined;
    const color = last.color === "w" ? "white" : "black";
    const whose = !game.playerColor
      ? `${last.color === "w" ? "White" : "Black"}'s`
      : game.playerColor === color
        ? "your"
        : "their";
    return explainMove(last, plies[at - 2], before, after, whose);
  }, [at, evals, fromReport, game.playerColor, last, plies, type]);

  const highlight = type ? `${MOVE_STYLE[type].color}99` : "rgba(235, 190, 60, 0.5)";
  const highlights = useMemo(
    () => (last ? { [last.from]: highlight, [last.to]: highlight } : undefined),
    [last, highlight],
  );
  const arrows = better
    ? [{ startSquare: better.slice(0, 2), endSquare: better.slice(2, 4), color: ARROW_COLOR }]
    : [];

  /** Jumps to a move, bringing the board back if it has scrolled away, as on phones. */
  function jumpTo(to: number) {
    setAt(to);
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
  const turn = (last?.after ?? startFen).split(" ")[1];
  const gameType = [
    game.event,
    game.timeClass && game.timeClass[0].toUpperCase() + game.timeClass.slice(1),
    timeControl && describeTimeControl(timeControl),
  ]
    .filter(Boolean)
    .join(", ");

  const nav = [
    { label: "First move", icon: "M6 5v14M19 5v14L9 12z", to: 0 },
    { label: "Previous move", icon: "M17 5v14L7 12z", to: at - 1 },
    { label: "Next move", icon: "M7 5v14l10-7z", to: at + 1 },
    { label: "Last move", icon: "M18 5v14M5 5v14l10-7z", to: plies.length },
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
            setAt(m.at);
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
                position: last?.after ?? startFen,
                allowDragging: false,
                allowDrawingArrows: false,
                animationDurationInMs: 150,
                arrows,
              }}
            />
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

      <div className="mx-auto flex w-full max-w-2xl lg:max-w-none flex-col gap-2 px-3 pb-3 sm:px-4 lg:col-start-2 lg:row-start-2 lg:flex-col-reverse lg:border-t lg:border-line lg:bg-panel lg:py-3">
        <div className="flex gap-2">
          {nav.map(({ label, icon, to }) => (
            <button
              key={label}
              aria-label={label}
              onClick={() => setAt(to)}
              disabled={to < 0 || to > plies.length || to === at}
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
        <p aria-live="polite" className="min-h-10 text-sm">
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
                {last.spent !== undefined && (
                  <span className="text-muted"> Took {formatSpent(last.spent)}.</span>
                )}
              </span>
            </span>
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
          className="@container py-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-3"
        >
          {/* Two columns when a small board leaves the room. */}
          <div className="grid grid-cols-1 items-start gap-3 @2xl:grid-cols-2">
            {error && (
              <p role="alert" className="tile text-sm text-blunder">
                {error}
              </p>
            )}
            {tab === "moves" ? (
              <section className="tile col-span-full">
                <h3 className="text-sm font-bold">{book.name ?? "Every move"}</h3>
                <div className="mt-2">
                  <MoveList plies={plies} moves={moves} at={at} onSelect={setAt} />
                </div>
              </section>
            ) : (
              <>
                {!done && (
                  <section className="tile space-y-3">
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
                    <div className="grid grid-cols-2 gap-3">
                      <ScoreTiles game={game} plies={plies} moves={moves} />
                    </div>
                    <AdvantageGraph
                      game={game}
                      plies={plies}
                      moves={moves}
                      evals={evals}
                      at={at}
                      onSelect={jumpTo}
                    />
                    <section className="tile">
                      <MoveCounts game={game} plies={plies} moves={moves} onShow={showNext} />
                    </section>
                  </>
                )}
                {puzzles.length > 0 && (
                  <section className="tile flex flex-wrap items-center justify-between gap-4">
                    <h3 className="text-xl leading-tight font-bold tracking-tight">
                      Replay the {puzzles.length === 1 ? "position" : "positions"} you got wrong
                    </h3>
                    <button
                      onClick={() => setPracticing(true)}
                      className="rounded-lg bg-accent px-6 py-3 font-bold text-accent-ink"
                    >
                      Practice {puzzles.length} {puzzles.length === 1 ? "mistake" : "mistakes"}
                    </button>
                  </section>
                )}
                {game.url && (
                  <a
                    href={game.url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-1 text-sm underline"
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

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Color, GameSummary } from "@/lib/chesscom";
import { findBookLine, type BookLine } from "@/lib/book";
import { classifyMove, MOVE_CLASSES, type ClassifiedMove, type MoveClass } from "@/lib/classify";
import { explainMove } from "@/lib/explain";
import { gameRating } from "@/lib/rating";
import { runOnEngines, type Evaluation } from "@/lib/engine";
import { parsePgn, uciToSan, type ParsedGame } from "@/lib/game";
import { formatScore, winPercent } from "@/lib/analysis";
import type { Moment } from "@/lib/report";
import { ARROW_COLOR, Board } from "./Board";
import { BoardBadge, MOVE_STYLE, MoveBadge } from "./MoveBadge";
import { playMoveSound } from "@/lib/sound";
import { Paint } from "./Paint";
import { MoveList } from "./MoveList";
import { SoundToggle } from "./SoundToggle";

/** Strong enough to catch club-level mistakes, quick enough for a whole game. */
const DEPTH = 14;
/** Moves worth explaining. */
const WEAK = new Set<MoveClass>(["inaccuracy", "miss", "mistake", "blunder"]);

interface Props {
  game: GameSummary;
  /** A mistake found by the report, shown before this game is analyzed in full. */
  moment?: Moment;
}

export function GameViewer({ game, moment }: Props) {
  const parsed = useMemo(() => {
    try {
      return parsePgn(game.pgn);
    } catch {
      return null;
    }
  }, [game.pgn]);
  if (!parsed) return <p role="alert">This game&apos;s moves couldn&apos;t be read.</p>;
  return <Viewer game={game} moment={moment} parsed={parsed} />;
}

function Viewer({ game, moment, parsed }: Props & { parsed: ParsedGame }) {
  const { plies, startFen } = parsed;
  /** Number of moves played on the board; 0 is the starting position. */
  const [at, setAt] = useState(moment?.at ?? 0);
  const [orientation, setOrientation] = useState<Color>(game.playerColor ?? "white");
  /** evals[i] is the position after i moves. */
  const [evals, setEvals] = useState<(Evaluation | undefined)[]>([]);
  const [book, setBook] = useState<BookLine>({ length: 0 });
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = useRef<AbortController | null>(null);

  useEffect(() => {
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
  }, [plies.length]);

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

  /** Goes to the next move of this kind by this side, wrapping around. */
  function showNext(color: "w" | "b", wanted: MoveClass) {
    const matches = plies.flatMap((p, i) =>
      p.color === color && moves[i]?.class === wanted ? [i + 1] : [],
    );
    setAt((now) => matches.find((m) => m > now) ?? matches[0] ?? now);
  }

  const nav = [
    { label: "First move", icon: "M6 5v14M19 5v14L9 12z", to: 0 },
    { label: "Previous move", icon: "M17 5v14L7 12z", to: at - 1 },
    { label: "Next move", icon: "M7 5v14l10-7z", to: at + 1 },
    { label: "Last move", icon: "M18 5v14M5 5v14l10-7z", to: plies.length },
  ];
  const top: Color = orientation === "white" ? "black" : "white";

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-xl space-y-2">
        <div className="flex items-center justify-between gap-3">
          <PlayerName game={game} color={top} />
          <div className="flex shrink-0 gap-2">
            <button
              onClick={() => setOrientation(top)}
              className="flex items-center gap-2 rounded-md border border-accent bg-panel px-3 py-1.5 text-sm font-medium"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="size-5 text-accent"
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
        <div className="flex flex-col gap-2 sm:flex-row">
          <EvalBar evaluation={current} orientation={orientation} />
          <div className="board board-wide relative min-w-0 sm:flex-1">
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
          </div>
        </div>
        <PlayerName game={game} color={orientation} />
        <div className="flex gap-2 pt-1">
          {nav.map(({ label, icon, to }) => (
            <button
              key={label}
              aria-label={label}
              onClick={() => setAt(to)}
              disabled={to < 0 || to > plies.length || to === at}
              className="flex-1 rounded-md border border-line bg-panel py-3 disabled:opacity-40"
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
      </div>

      <div className="space-y-4">
        <p aria-live="polite" className="min-h-6 text-sm">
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
              </span>
            </span>
          )}
        </p>
        {error && (
          <p role="alert" className="text-sm text-blunder">
            {error}
          </p>
        )}
        {running ? (
          <div className="space-y-1">
            <p className="text-sm text-muted">
              {checked} of {plies.length + 1} positions checked
            </p>
            <progress
              aria-label="Analysis progress"
              className="h-2 w-full accent-accent"
              value={checked}
              max={plies.length + 1}
            />
          </div>
        ) : (
          !done && (
            <button
              onClick={analyze}
              className="w-full rounded-md bg-accent px-4 py-2 font-medium text-accent-ink"
            >
              Analyze this game
            </button>
          )
        )}
        {done && (
          <Summary
            game={game}
            colors={plies.map((p) => p.color)}
            moves={moves}
            onShow={showNext}
          />
        )}
        {book.name && <p className="text-sm text-muted">{book.name}</p>}

        <MoveList plies={plies} moves={moves} at={at} onSelect={setAt} />
        {game.url && (
          <a href={game.url} target="_blank" rel="noreferrer" className="text-sm underline">
            View on Chess.com
          </a>
        )}
      </div>
    </div>
  );
}

function PlayerName({ game, color }: { game: GameSummary; color: Color }) {
  const { name, rating } = game[color];
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm">
      <span
        aria-hidden
        className="size-3 shrink-0 overflow-hidden rounded-full border border-muted"
      >
        <Paint color={color === "white" ? "#ffffff" : "#000000"} />
      </span>
      <span className="truncate font-medium">{name}</span>
      {rating && <span className="text-muted">{rating}</span>}
    </p>
  );
}

/** Lies above the board on phones and stands beside it on larger screens. */
function EvalBar({ evaluation, orientation }: { evaluation?: Evaluation; orientation: Color }) {
  const white = evaluation ? winPercent(evaluation.score) : 50;
  const label = evaluation ? formatScore(evaluation.score) : "";
  const direction =
    orientation === "white" ? "flex-row sm:flex-col-reverse" : "flex-row-reverse sm:flex-col";
  return (
    <div className="flex items-center gap-2 sm:w-9 sm:flex-col sm:gap-1">
      <div
        aria-hidden
        className={`flex h-3 flex-1 overflow-hidden rounded-sm border border-line sm:h-auto sm:w-4 ${direction} ${evaluation ? "" : "opacity-30"}`}
      >
        <div
          className="h-full w-(--white) shrink-0 transition-[width,height] sm:h-(--white) sm:w-full"
          style={{ "--white": `${white}%` } as React.CSSProperties}
        >
          <Paint color="#f6f7f2" />
        </div>
        <div className="min-h-0 min-w-0 flex-1">
          <Paint color="#26302a" />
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

interface SummaryProps {
  game: GameSummary;
  colors: ("w" | "b")[];
  moves: (ClassifiedMove | undefined)[];
  onShow: (color: "w" | "b", type: MoveClass) => void;
}

function Summary({ game, colors, moves, onShow }: SummaryProps) {
  const sides = (["w", "b"] as const).map((color) => {
    const own = moves.filter((m, i) => m !== undefined && colors[i] === color) as ClassifiedMove[];
    const player = color === "w" ? game.white : game.black;
    const accuracy = own.length
      ? own.reduce((sum, m) => sum + m.accuracy, 0) / own.length
      : undefined;
    return {
      color,
      name: player.name,
      accuracy: accuracy === undefined ? "–" : `${Math.round(accuracy)}%`,
      // Wait for the whole game: the number would jump around while moves come in.
      rating:
        accuracy !== undefined && moves.every((m) => m !== undefined)
          ? gameRating(accuracy, own.length, player.rating)
          : undefined,
      count: (type: MoveClass) => own.filter((m) => m.class === type).length,
    };
  });
  return (
    <table className="card w-full table-fixed border-separate border-spacing-0 pb-1.5 text-sm">
      <thead>
        <tr className="*:border-b *:border-line">
          <td className="w-2/5 px-3 py-2" />
          {sides.map((s) => (
            <th key={s.color} scope="col" className="truncate px-3 py-2 text-right font-medium">
              {s.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular-nums">
        <tr>
          <th scope="row" className="px-3 py-1.5 text-left font-normal">
            Accuracy
          </th>
          {sides.map((s) => (
            <td key={s.color} className="px-3 py-1.5 text-right font-semibold">
              {s.accuracy}
            </td>
          ))}
        </tr>
        {MOVE_CLASSES.map((type) => (
          <tr key={type}>
            <th scope="row" className="px-3 py-1 text-left font-normal">
              <span className="flex items-center gap-2">
                <MoveBadge type={type} className="size-5 text-[0.65rem]" />
                {MOVE_STYLE[type].many}
              </span>
            </th>
            {sides.map((s) => {
              const count = s.count(type);
              return (
                <td key={s.color} className="px-3 py-1 text-right">
                  {count > 0 ? (
                    <button
                      onClick={() => onShow(s.color, type)}
                      aria-label={`${MOVE_STYLE[type].many} by ${s.name}: ${count}. Show next`}
                      className="font-medium underline decoration-line underline-offset-4 hover:decoration-ink"
                    >
                      {count}
                    </button>
                  ) : (
                    <span className="text-muted">0</span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
        <tr className="*:border-t *:border-line">
          <th scope="row" className="px-3 pt-3 pb-2 text-left font-semibold">
            Game rating
            <span className="block text-xs font-normal text-muted">estimate</span>
          </th>
          {sides.map((s) => (
            <td key={s.color} className="px-3 pt-3 pb-2 text-right align-top text-xl font-semibold">
              {s.rating ?? "–"}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

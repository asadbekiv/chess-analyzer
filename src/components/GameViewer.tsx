"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chessboard } from "react-chessboard";
import type { Color, GameSummary } from "@/lib/chesscom";
import { Engine, type Evaluation } from "@/lib/engine";
import { parsePgn, uciToSan, type ParsedGame } from "@/lib/game";
import { formatScore, reviewMove, winPercent, type Judgement, type MoveReview } from "@/lib/analysis";
import type { Moment } from "@/lib/report";
import { MoveList } from "./MoveList";

/** Strong enough to catch club-level mistakes, quick enough for a whole game. */
const DEPTH = 16;
const JUDGEMENTS: Judgement[] = ["inaccuracy", "mistake", "blunder"];
const PLURAL = { inaccuracy: "Inaccuracies", mistake: "Mistakes", blunder: "Blunders" };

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
  const [evals, setEvals] = useState<Evaluation[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const engine = useRef<Engine | null>(null);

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

  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );

  const reviews = useMemo<MoveReview[]>(
    () => plies.slice(0, Math.max(0, evals.length - 1)).map((p, i) => reviewMove(p, evals[i], evals[i + 1])),
    [plies, evals],
  );

  async function analyze() {
    const sf = new Engine();
    engine.current = sf;
    setRunning(true);
    setError(null);
    setEvals([]);
    try {
      await sf.init();
      for (const fen of [startFen, ...plies.map((p) => p.after)]) {
        const result = await sf.evaluate(fen, DEPTH);
        if (engine.current !== sf) return;
        setEvals((prev) => [...prev, result]);
      }
    } catch (err) {
      if (engine.current !== sf) return;
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      sf.dispose();
      if (engine.current === sf) {
        engine.current = null;
        setRunning(false);
      }
    }
  }

  const done = evals.length === plies.length + 1;
  const last = at > 0 ? plies[at - 1] : null;
  const current = evals[at] as Evaluation | undefined;
  const review = reviews[at - 1] as MoveReview | undefined;
  const fromReport = !review && moment?.at === at ? moment : undefined;
  const judgement = review?.judgement ?? fromReport?.judgement;
  const better = judgement && (fromReport ? fromReport.bestUci : evals[at - 1].bestMove);

  const squareStyles = last
    ? Object.fromEntries([last.from, last.to].map((s) => [s, { backgroundColor: "rgba(235, 190, 60, 0.5)" }]))
    : {};
  const arrows = better
    ? [{ startSquare: better.slice(0, 2), endSquare: better.slice(2, 4), color: "#2f6b46" }]
    : [];

  const nav = [
    { label: "First move", icon: "⏮", to: 0 },
    { label: "Previous move", icon: "◀", to: at - 1 },
    { label: "Next move", icon: "▶", to: at + 1 },
    { label: "Last move", icon: "⏭", to: plies.length },
  ];
  const top: Color = orientation === "white" ? "black" : "white";

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-xl space-y-2">
        <PlayerName game={game} color={top} />
        <div className="flex gap-2">
          <EvalBar evaluation={current} orientation={orientation} />
          <div className="min-w-0 flex-1">
            <Chessboard
              options={{
                id: "replay",
                position: last?.after ?? startFen,
                boardOrientation: orientation,
                allowDragging: false,
                allowDrawingArrows: false,
                animationDurationInMs: 150,
                squareStyles,
                arrows,
                darkSquareStyle: { backgroundColor: "#6f9379" },
                lightSquareStyle: { backgroundColor: "#eaeede" },
              }}
            />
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
              className="flex-1 rounded-md border border-line bg-panel py-2 disabled:opacity-40"
            >
              {icon}
              {"\uFE0E"}
            </button>
          ))}
          <button
            onClick={() => setOrientation(top)}
            className="rounded-md border border-line bg-panel px-4 py-2 text-sm"
          >
            Flip
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {error && (
          <p role="alert" className="text-sm text-blunder">
            {error}
          </p>
        )}
        {running ? (
          <div className="space-y-1">
            <p className="text-sm text-muted">
              Analyzing move {Math.min(evals.length, plies.length)} of {plies.length}
            </p>
            <progress
              aria-label="Analysis progress"
              className="h-2 w-full accent-accent"
              value={evals.length}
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
        {done && <Summary game={game} colors={plies.map((p) => p.color)} reviews={reviews} />}

        <p aria-live="polite" className="min-h-6 text-sm">
          {last && better && judgement && (
            <>
              <strong className="text-ink">{last.san}</strong> was{" "}
              {judgement === "inaccuracy" ? "an" : "a"}{" "}
              <span style={{ color: `var(--${judgement})` }} className="font-medium">
                {judgement}
              </span>
              . Best was <strong>{uciToSan(last.before, better)}</strong>.
            </>
          )}
        </p>

        <MoveList plies={plies} reviews={reviews} at={at} onSelect={setAt} />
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
    <p className="flex items-center gap-2 text-sm">
      <span
        aria-hidden
        className={`size-3 rounded-full border border-muted ${color === "white" ? "bg-white" : "bg-black"}`}
      />
      <span className="truncate font-medium">{name}</span>
      {rating && <span className="text-muted">{rating}</span>}
    </p>
  );
}

function EvalBar({ evaluation, orientation }: { evaluation?: Evaluation; orientation: Color }) {
  const white = evaluation ? winPercent(evaluation.score) : 50;
  const label = evaluation ? formatScore(evaluation.score) : "";
  return (
    <div className="flex w-9 flex-col items-center gap-1">
      <div
        aria-hidden
        className={`flex w-4 flex-1 overflow-hidden rounded-sm border border-line bg-[#26302a] ${orientation === "white" ? "flex-col-reverse" : "flex-col"} ${evaluation ? "" : "opacity-30"}`}
      >
        <div className="w-full bg-[#f6f7f2] transition-[height]" style={{ height: `${white}%` }} />
      </div>
      <span aria-label={label ? `Evaluation ${label}` : undefined} className="h-4 font-mono text-xs">
        {label}
      </span>
    </div>
  );
}

function Summary({
  game,
  colors,
  reviews,
}: {
  game: GameSummary;
  colors: ("w" | "b")[];
  reviews: MoveReview[];
}) {
  const sides = (["w", "b"] as const).map((c) => {
    const own = reviews.filter((_, i) => colors[i] === c);
    return {
      name: c === "w" ? game.white.name : game.black.name,
      accuracy: own.length
        ? `${(own.reduce((sum, r) => sum + r.accuracy, 0) / own.length).toFixed(0)}%`
        : "–",
      count: (j: Judgement) => own.filter((r) => r.judgement === j).length,
    };
  });
  return (
    <table className="w-full table-fixed rounded-lg border border-line bg-panel text-sm">
      <thead>
        <tr className="border-b border-line">
          <td className="px-3 py-2" />
          {sides.map((s, i) => (
            <th key={i} scope="col" className="truncate px-3 py-2 text-right font-medium">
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
          {sides.map((s, i) => (
            <td key={i} className="px-3 py-1.5 text-right font-semibold">
              {s.accuracy}
            </td>
          ))}
        </tr>
        {JUDGEMENTS.map((j) => (
          <tr key={j}>
            <th scope="row" className="px-3 py-1.5 text-left font-normal" style={{ color: `var(--${j})` }}>
              {PLURAL[j]}
            </th>
            {sides.map((s, i) => (
              <td key={i} className="px-3 py-1.5 text-right">
                {s.count(j)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

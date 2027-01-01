"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GameSummary } from "@/lib/chesscom";
import { buildPuzzles } from "@/lib/practice";
import {
  analyzeGames,
  buildAdvice,
  buildReport,
  ERROR_KINDS,
  errorRate,
  PHASES,
  scorePercent,
  type AnalyzedGame,
  type ErrorKind,
  type Moment,
  type Report,
} from "@/lib/report";
import { PracticePanel } from "./PracticePanel";

const KIND_LABEL: Record<ErrorKind, string> = {
  material: "Lost material to the reply",
  mate: "Allowed a forced checkmate",
  winning: "Gave up a winning position",
  other: "Other",
};
const PHASE_LABEL = { opening: "Opening (moves 1–10)", middlegame: "Middlegame", endgame: "Endgame" };
/** Below this, patterns are mostly luck. */
const ENOUGH_GAMES = 10;

interface Props {
  games: GameSummary[];
  practicing: boolean;
  onPractice: (practicing: boolean) => void;
  /** Opens a game, at the given mistake if there is one. */
  onOpenGame: (game: GameSummary, moment?: Moment) => void;
}

export function ReportPanel({ games, practicing, onPractice, onOpenGame }: Props) {
  const [timeClass, setTimeClass] = useState("all");
  const [limit, setLimit] = useState(20);
  const [total, setTotal] = useState(0);
  const [finished, setFinished] = useState(0);
  const [analyzed, setAnalyzed] = useState<AnalyzedGame[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const job = useRef<AbortController | null>(null);

  useEffect(() => () => job.current?.abort(), []);

  const timeClasses = [...new Set(games.map((g) => g.timeClass))].filter((t) => t !== undefined);
  const matching = timeClass === "all" ? games : games.filter((g) => g.timeClass === timeClass);
  const chosen = matching.slice(0, limit);

  async function start() {
    const controller = new AbortController();
    job.current = controller;
    setTotal(chosen.length);
    setFinished(0);
    setAnalyzed([]);
    setError(null);
    setRunning(true);
    try {
      await analyzeGames(chosen, controller.signal, (result) => {
        if (controller.signal.aborted) return;
        setFinished((n) => n + 1);
        if (result) setAnalyzed((prev) => [...prev, result]);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed.");
    } finally {
      setRunning(false);
    }
  }

  const report = useMemo(() => (analyzed.length ? buildReport(analyzed) : null), [analyzed]);
  const puzzles = useMemo(() => buildPuzzles(analyzed.map(({ game, findings }) => ({ game, moments: findings.moments }))), [analyzed]);

  if (practicing && puzzles.length === 0) {
    return (
      <section className="tile space-y-3">
        <h2 className="text-2xl font-bold tracking-tight">Practice your mistakes</h2>
        <p className="text-sm text-muted">
          {running
            ? `Your games are being checked: ${finished} of ${total} done. Puzzles appear as mistakes are found.`
            : report
              ? "There are no mistakes to practice in the games you checked. Try more games."
              : "Puzzles are made from your own mistakes, so your games need to be checked first."}
        </p>
        <button
          onClick={() => onPractice(false)}
          className="rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink"
        >
          Go to your report
        </button>
      </section>
    );
  }

  if (practicing) {
    return (
      <PracticePanel
        puzzles={puzzles}
        exitLabel="Your report"
        onExit={() => onPractice(false)}
        onOpenMoment={onOpenGame}
      />
    );
  }

  return (
    <div className="space-y-3">
      <section className="tile">
        <h2 className="text-2xl font-bold tracking-tight">Your report</h2>
        <p className="mt-1 text-sm text-muted">
          Checks your recent games with Stockfish and shows what costs you the most points. Keep this tab
          open while it runs. Games already checked are remembered on this device.
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-muted">Time control</span>
            <select
              value={timeClass}
              onChange={(e) => setTimeClass(e.target.value)}
              disabled={running}
              className="rounded-lg border border-line bg-bg px-3 py-2"
            >
              <option value="all">All</option>
              {timeClasses.map((t) => (
                <option key={t} value={t}>
                  {t[0].toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">Games</span>
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              disabled={running}
              className="rounded-lg border border-line bg-bg px-3 py-2"
            >
              {[20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  Latest {n}
                </option>
              ))}
            </select>
          </label>
          {running ? (
            <button
              onClick={() => job.current?.abort()}
              className="rounded-lg border border-line px-4 py-2 font-medium"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={start}
              disabled={chosen.length === 0}
              className="rounded-lg bg-accent px-4 py-2 font-medium text-accent-ink disabled:opacity-50"
            >
              Analyze {chosen.length} {chosen.length === 1 ? "game" : "games"}
            </button>
          )}
        </div>
        {chosen.length < limit && (
          <p className="mt-3 text-sm text-muted">
            Only {chosen.length} loaded so far. Use “Load older games” in the list to include more.
          </p>
        )}
        {running && (
          <div className="mt-4 space-y-1">
            <p className="text-sm text-muted">
              {finished} of {total} games checked
            </p>
            <progress
              aria-label="Report progress"
              className="h-2 w-full accent-mark"
              value={finished}
              max={total}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-blunder">
            {error}
          </p>
        )}
      </section>
      {puzzles.length > 0 && !running && (
        <section className="tile flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold tracking-tight">Practice your mistakes</h3>
            <p className="text-sm">
              Get the same positions again and find the move you missed.
            </p>
          </div>
          <button
            onClick={() => onPractice(true)}
            className="rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink"
          >
            Practice {puzzles.length} {puzzles.length === 1 ? "position" : "positions"}
          </button>
        </section>
      )}
      {report && <ReportView report={report} running={running} onOpenGame={onOpenGame} />}
    </div>
  );
}

function ReportView({
  report: r,
  running,
  onOpenGame,
}: {
  report: Report;
  running: boolean;
  onOpenGame: Props["onOpenGame"];
}) {
  const advice = buildAdvice(r);
  const maxPhase = Math.max(...PHASES.map((p) => errorRate(r.phases[p])));
  const kinds = ERROR_KINDS.filter((k) => r.kinds[k] > 0).sort((a, b) => r.kinds[b] - r.kinds[a]);

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label={`Score in ${r.games} ${r.games === 1 ? "game" : "games"}`} value={`${Math.round(scorePercent(r))}%`}>
          {r.wins} won, {r.draws} drawn, {r.losses} lost
        </Stat>
        <Stat label="Accuracy" value={`${Math.round(r.accuracy)}%`}>
          average per game
        </Stat>
        <Stat label="Mistakes and blunders" value={(r.overall.errors / r.games).toFixed(1)}>
          per game
        </Stat>
        <Stat label="Score by color" value={`${colorScore(r, "white")} / ${colorScore(r, "black")}`}>
          as White / as Black
        </Stat>
      </dl>

      <section className="tile">
        <h3 className="mb-3 text-xl font-bold tracking-tight">What to work on</h3>
        {r.games < ENOUGH_GAMES && !running && (
          <p className="mb-3 text-sm text-muted">
            This is based on only {r.games} {r.games === 1 ? "game" : "games"}, so treat it as a first
            impression.
          </p>
        )}
        {advice.length > 0 ? (
          <ol className="space-y-3">
            {advice.map((a) => (
              <li key={a.title} className="rounded-lg bg-raised p-4">
                <h4 className="font-medium">{a.title}</h4>
                <p className="mt-1 text-sm text-muted">{a.evidence}</p>
                <p className="mt-2 text-sm">{a.action}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">
            {running
              ? "Looking for patterns…"
              : "No single weakness stands out in these games. Add more games, or go through your costliest moments below."}
          </p>
        )}
      </section>

      <div className="grid gap-3 md:grid-cols-2">
        <section className="tile">
          <h3 className="text-xl font-bold tracking-tight">Where you go wrong</h3>
          <p className="mb-3 text-sm text-muted">Mistakes and blunders per 100 moves</p>
          <ul className="space-y-3">
            {PHASES.map((p) => (
              <Bar
                key={p}
                label={PHASE_LABEL[p]}
                value={r.phases[p].moves ? errorRate(r.phases[p]).toFixed(1) : "–"}
                detail={`${r.phases[p].errors} in ${r.phases[p].moves} moves`}
                share={maxPhase ? errorRate(r.phases[p]) / maxPhase : 0}
              />
            ))}
          </ul>
        </section>
        <section className="tile">
          <h3 className="text-xl font-bold tracking-tight">How you go wrong</h3>
          <p className="mb-3 text-sm text-muted">Number of mistakes and blunders</p>
          {kinds.length ? (
            <ul className="space-y-3">
              {kinds.map((k) => (
                <Bar
                  key={k}
                  label={KIND_LABEL[k]}
                  value={String(r.kinds[k])}
                  detail={`${Math.round((100 * r.kinds[k]) / r.overall.errors)}% of them`}
                  share={r.kinds[k] / r.kinds[kinds[0]]}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">None in these games.</p>
          )}
        </section>
      </div>

      {r.openings.length > 0 && (
        <section className="tile">
          <h3 className="mb-3 text-xl font-bold tracking-tight">Openings</h3>
          <div className="-mx-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-muted">
                  <th scope="col" className="px-3 py-2 font-normal">Opening</th>
                  <th scope="col" className="px-3 py-2 font-normal">As</th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">Games</th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">Score</th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">Accuracy</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {r.openings.slice(0, 10).map((o) => (
                  <tr key={`${o.color}:${o.name}`}>
                    <th scope="row" className="px-3 py-1.5 text-left font-medium">{o.name}</th>
                    <td className="px-3 py-1.5">{o.color === "white" ? "White" : "Black"}</td>
                    <td className="px-3 py-1.5 text-right">{o.games}</td>
                    <td className="px-3 py-1.5 text-right">{Math.round(scorePercent(o))}%</td>
                    <td className="px-3 py-1.5 text-right">{Math.round(o.accuracy)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="tile">
        <h3 className="text-xl font-bold tracking-tight">Game by game</h3>
        <p className="mb-3 text-sm text-muted">
          Game rating estimates the level you played at, from your rating and your accuracy.
        </p>
        <div className="-mx-3 max-h-96 overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-muted">
                <th scope="col" className="px-3 py-2 font-normal">Opponent</th>
                <th scope="col" className="px-3 py-2 font-normal">Result</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Accuracy</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">Game rating</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {r.rows.map(({ game, accuracy, rating }) => (
                <tr key={game.id}>
                  <th scope="row" className="max-w-32 px-3 py-1.5 text-left font-medium">
                    <button
                      onClick={() => onOpenGame(game)}
                      className="block max-w-full truncate underline decoration-line underline-offset-4 hover:decoration-ink"
                    >
                      {game.playerColor === "white" ? game.black.name : game.white.name}
                    </button>
                  </th>
                  <td className="px-3 py-1.5">
                    {game.outcome === "win" ? "Won" : game.outcome === "draw" ? "Drew" : "Lost"}
                  </td>
                  <td className="px-3 py-1.5 text-right">{Math.round(accuracy)}%</td>
                  <td className="px-3 py-1.5 text-right font-semibold">{rating ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {r.worst.length > 0 && (
        <section className="tile">
          <h3 className="mb-3 text-xl font-bold tracking-tight">Your costliest moments</h3>
          <ul className="-mx-3 divide-y divide-line">
            {r.worst.map(({ game, moment }) => (
              <li key={game.id}>
                <button
                  onClick={() => onOpenGame(game, moment)}
                  className="flex w-full flex-wrap justify-between gap-x-4 px-3 py-2 text-left text-sm -outline-offset-2 hover:bg-raised"
                >
                  <span>
                    Move {Math.ceil(moment.at / 2)}: <strong>{moment.san}</strong>
                    {moment.bestSan && <> instead of <strong>{moment.bestSan}</strong></>}
                  </span>
                  <span className="text-muted">
                    vs {game.playerColor === "white" ? game.black.name : game.white.name}, winning chances −
                    {Math.round(moment.loss)} points
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function colorScore(r: Report, color: "white" | "black"): string {
  return r.byColor[color].games ? `${Math.round(scorePercent(r.byColor[color]))}%` : "–";
}

interface StatProps {
  label: string;
  value: string;
  children: React.ReactNode;
}

function Stat({ label, value, children }: StatProps) {
  return (
    <div className="tile">
      <dt className="text-sm font-bold">{label}</dt>
      <dd className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">{value}</dd>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function Bar({ label, value, detail, share }: { label: string; value: string; detail: string; share: number }) {
  return (
    <li className="text-sm">
      <div className="flex justify-between gap-3">
        <span>{label}</span>
        <span>
          <span className="text-muted">{detail}</span>{" "}
          <strong className="ml-2 tabular-nums">{value}</strong>
        </span>
      </div>
      <div aria-hidden className="mt-1 h-2">
        <div className="h-full rounded-r bg-mark" style={{ width: `${share * 100}%` }} />
      </div>
    </li>
  );
}

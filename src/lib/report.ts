import { Chess, type Square } from "chess.js";
import { reviewMove, winPercent, type Judgement } from "./analysis";
import type { Color, GameSummary } from "./chesscom";
import { runOnEngines, type Engine, type Evaluation } from "./engine";
import { explainMove } from "./explain";
import { PIECE_VALUE } from "./material";
import { gameRating } from "./rating";
import { countGame } from "./site-totals";
import { parsePgn, uciToSan, type Ply } from "./game";

/** Shallower than a single-game review, since a report covers many games. */
const DEPTH = 14;
const CACHE_PREFIX = `chess-analyzer:v2:d${DEPTH}:`;
/** Results saved before moves came with explanations. */
const OLD_CACHE_PREFIX = "chess-analyzer:v1:d";

export const PHASES = ["opening", "middlegame", "endgame"] as const;
export type Phase = (typeof PHASES)[number];
export const ERROR_KINDS = ["mate", "material", "winning", "other"] as const;
export type ErrorKind = (typeof ERROR_KINDS)[number];

/** Moves made, and how many of them were mistakes or blunders. */
export interface Tally {
  moves: number;
  errors: number;
}

/** One of the player's mistakes or blunders. */
export interface Moment {
  /** Moves played once it's on the board, as in the game viewer. */
  at: number;
  san: string;
  judgement: Judgement;
  loss: number;
  kind: ErrorKind;
  /** A sentence on what was wrong with it, addressed to the player. */
  why: string;
  bestUci?: string;
  bestSan?: string;
}

/** What the engine found about the player's moves in one game. Cached. */
export interface Findings {
  opening?: string;
  accuracy: number;
  phases: Record<Phase, Tally>;
  /** Moves made with under a tenth of the starting time left, and the rest. */
  lowTime: Tally;
  normalTime: Tally;
  moments: Moment[];
}

export interface AnalyzedGame {
  game: GameSummary;
  findings: Findings;
}

function phaseOf(ply: Ply): Phase {
  const [board, , , , , move] = ply.before.split(" ");
  const pieces = board.match(/[nbrq]/gi)?.length ?? 0;
  if (pieces <= 6) return "endgame";
  return Number(move) <= 10 ? "opening" : "middlegame";
}

function kindOf(ply: Ply, before: Evaluation, after: Evaluation): ErrorKind {
  const sign = ply.color === "w" ? 1 : -1;
  const { score, bestMove } = after;
  if (score.type === "mate" && sign * score.value < 0) return "mate";
  if (bestMove) {
    const lost = new Chess(ply.after).get(bestMove.slice(2, 4) as Square);
    const gained = new Chess(ply.before).get(ply.to as Square);
    if (lost && PIECE_VALUE[lost.type] > (gained ? PIECE_VALUE[gained.type] : 0)) return "material";
  }
  const chances = winPercent(before.score);
  return (ply.color === "w" ? chances : 100 - chances) >= 70 ? "winning" : "other";
}

/** The move as a moment to learn from, if it was a mistake or a blunder. */
export function findMoment(
  plies: Ply[],
  i: number,
  before: Evaluation,
  after: Evaluation,
): Moment | undefined {
  const ply = plies[i];
  const { judgement, loss } = reviewMove(ply, before, after);
  if (judgement !== "mistake" && judgement !== "blunder") return undefined;
  return {
    at: i + 1,
    san: ply.san,
    judgement,
    loss,
    kind: kindOf(ply, before, after),
    why: explainMove(ply, plies[i - 1], before, after, "your"),
    bestUci: before.bestMove,
    bestSan: before.bestMove && uciToSan(ply.before, before.bestMove),
  };
}

async function analyzeGame(engine: Engine, game: GameSummary): Promise<Findings> {
  const { startFen, plies, opening } = parsePgn(game.pgn);
  const side = game.playerColor === "black" ? "b" : "w";
  const findings: Findings = {
    opening,
    accuracy: 0,
    phases: {
      opening: { moves: 0, errors: 0 },
      middlegame: { moves: 0, errors: 0 },
      endgame: { moves: 0, errors: 0 },
    },
    lowTime: { moves: 0, errors: 0 },
    normalTime: { moves: 0, errors: 0 },
    moments: [],
  };

  await engine.newGame();
  let before = await engine.evaluate(startFen, DEPTH);
  let accuracy = 0;
  let moves = 0;
  for (const [i, ply] of plies.entries()) {
    const after = await engine.evaluate(ply.after, DEPTH);
    if (ply.color === side) {
      const review = reviewMove(ply, before, after);
      const serious = review.judgement === "mistake" || review.judgement === "blunder";
      moves++;
      accuracy += review.accuracy;

      const tallies = [findings.phases[phaseOf(ply)]];
      if (game.baseTime && ply.clock !== undefined) {
        tallies.push(ply.clock < game.baseTime / 10 ? findings.lowTime : findings.normalTime);
      }
      for (const t of tallies) {
        t.moves++;
        if (serious) t.errors++;
      }
      const moment = findMoment(plies, i, before, after);
      if (moment) findings.moments.push(moment);
    }
    before = after;
  }
  findings.accuracy = moves ? accuracy / moves : 0;
  return findings;
}

function readCache(game: GameSummary): Findings | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${game.playerColor}:${game.id}`);
    return raw ? (JSON.parse(raw) as Findings) : null;
  } catch {
    return null;
  }
}

function writeCache(game: GameSummary, findings: Findings) {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${game.playerColor}:${game.id}`, JSON.stringify(findings));
  } catch {
    // Storage is full or blocked; the game is just analyzed again next time.
  }
}

function clearOldCache() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(OLD_CACHE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Storage is blocked, so there's nothing to clear.
  }
}

/** Games too short to have been played out, such as instant aborts, say nothing. */
function isPlayed(game: GameSummary): boolean {
  try {
    return parsePgn(game.pgn).plies.length >= 2;
  } catch {
    return false;
  }
}

/**
 * Analyzes games on a few engines at once, reporting each as it finishes
 * (null when a game is skipped). Resolves early if the signal aborts.
 */
export async function analyzeGames(
  games: GameSummary[],
  signal: AbortSignal,
  onResult: (result: AnalyzedGame | null) => void,
): Promise<void> {
  clearOldCache();
  const queue: GameSummary[] = [];
  for (const game of games) {
    const cached = readCache(game);
    if (cached) onResult({ game, findings: cached });
    else if (isPlayed(game)) queue.push(game);
    else onResult(null);
  }

  await runOnEngines(queue, signal, async (engine, game) => {
    const findings = await analyzeGame(engine, game);
    writeCache(game, findings);
    const { opening, middlegame, endgame } = findings.phases;
    const played = noMoves();
    for (const tally of [opening, middlegame, endgame]) addTally(played, tally);
    if (!signal.aborted) countGame(game.id, played.moves, played.errors);
    onResult({ game, findings });
  });
}

export interface Results {
  games: number;
  wins: number;
  draws: number;
  losses: number;
}

export interface OpeningRow extends Results {
  name: string;
  color: Color;
  accuracy: number;
}

export interface GameRow {
  game: GameSummary;
  accuracy: number;
  /** Estimated rating the player performed at; absent for very short games. */
  rating?: number;
}

export interface Report extends Results {
  accuracy: number;
  /** Every game, newest first. */
  rows: GameRow[];
  overall: Tally;
  phases: Record<Phase, Tally>;
  lowTime: Tally;
  normalTime: Tally;
  kinds: Record<ErrorKind, number>;
  byColor: Record<Color, Results>;
  lostOnTime: number;
  openings: OpeningRow[];
  /** The costliest errors, at most one per game. */
  worst: { game: GameSummary; moment: Moment }[];
}

const noResults = (): Results => ({ games: 0, wins: 0, draws: 0, losses: 0 });
const noMoves = (): Tally => ({ moves: 0, errors: 0 });

function countResult(r: Results, game: GameSummary) {
  r.games++;
  if (game.outcome === "win") r.wins++;
  else if (game.outcome === "draw") r.draws++;
  else r.losses++;
}

function addTally(to: Tally, from: Tally) {
  to.moves += from.moves;
  to.errors += from.errors;
}

/** Points scored, as a percentage: a draw is worth half a win. */
export function scorePercent(r: Results): number {
  return r.games ? (100 * (r.wins + r.draws / 2)) / r.games : 0;
}

/** Mistakes and blunders per 100 moves. */
export function errorRate(t: Tally): number {
  return t.moves ? (100 * t.errors) / t.moves : 0;
}

export function buildReport(analyzed: AnalyzedGame[]): Report {
  const report: Report = {
    ...noResults(),
    accuracy: 0,
    rows: [],
    overall: noMoves(),
    phases: { opening: noMoves(), middlegame: noMoves(), endgame: noMoves() },
    lowTime: noMoves(),
    normalTime: noMoves(),
    kinds: { mate: 0, material: 0, winning: 0, other: 0 },
    byColor: { white: noResults(), black: noResults() },
    lostOnTime: 0,
    openings: [],
    worst: [],
  };
  const openings = new Map<string, OpeningRow>();

  for (const { game, findings } of analyzed) {
    const color = game.playerColor ?? "white";
    countResult(report, game);
    countResult(report.byColor[color], game);
    report.accuracy += findings.accuracy / analyzed.length;
    const moves = PHASES.reduce((sum, p) => sum + findings.phases[p].moves, 0);
    const rating = gameRating(findings.accuracy, moves, game[color].rating);
    report.rows.push({ game, accuracy: findings.accuracy, rating });
    if (game.result === "timeout") report.lostOnTime++;
    for (const phase of PHASES) {
      addTally(report.phases[phase], findings.phases[phase]);
      addTally(report.overall, findings.phases[phase]);
    }
    addTally(report.lowTime, findings.lowTime);
    addTally(report.normalTime, findings.normalTime);
    for (const m of findings.moments) report.kinds[m.kind]++;

    if (findings.opening) {
      const key = `${color}:${findings.opening}`;
      const row = openings.get(key) ?? {
        ...noResults(),
        name: findings.opening,
        color,
        accuracy: 0,
      };
      openings.set(key, row);
      row.accuracy = (row.accuracy * row.games + findings.accuracy) / (row.games + 1);
      countResult(row, game);
    }
    if (findings.moments.length) {
      const moment = findings.moments.reduce((a, b) => (b.loss > a.loss ? b : a));
      report.worst.push({ game, moment });
    }
  }
  report.rows.sort((a, b) => Number(b.game.endedAt ?? 0) - Number(a.game.endedAt ?? 0));
  report.openings = [...openings.values()].sort((a, b) => b.games - a.games);
  report.worst = report.worst.sort((a, b) => b.moment.loss - a.moment.loss).slice(0, 5);
  return report;
}

export interface Advice {
  title: string;
  evidence: string;
  action: string;
}

const PHASE_ADVICE: Record<Phase, string> = {
  opening:
    "Pick one opening as White and one reply each to 1.e4 and 1.d4, and learn the ideas behind the first 8 moves rather than memorizing lines.",
  middlegame:
    "Solve 10–15 tactics puzzles a day, and before each move ask what your opponent's last move threatens.",
  endgame:
    "Practise king and pawn endings first, then basic rook endings. They come up most and decide the most points.",
};

const KIND_ADVICE: Partial<Record<ErrorKind, { title: string; what: string; action: string }>> = {
  material: {
    title: "Stop leaving pieces to be taken",
    what: "let your opponent win material with the best reply",
    action:
      "Before every move, check each capture your opponent could make afterwards. Puzzles on hanging pieces and forks train exactly this.",
  },
  mate: {
    title: "Watch your king",
    what: "allowed a forced checkmate",
    action:
      "Look at every check your opponent has before you move, castle early, and practise mate-in-2 puzzles to spot the patterns.",
  },
  winning: {
    title: "Finish games you're winning",
    what: "threw away a clearly better position",
    action:
      "When you're ahead, trade pieces, avoid complications, and take extra time to look for your opponent's only threats.",
  },
};

const pct = (n: number) => `${Math.round(n)}%`;

/** Patterns with enough games behind them to act on, most useful first. */
export function buildAdvice(r: Report): Advice[] {
  const advice: Advice[] = [];
  const rate = errorRate(r.overall);

  const [kind, count] = (Object.entries(r.kinds) as [ErrorKind, number][])
    .filter(([k]) => k !== "other")
    .reduce((a, b) => (b[1] > a[1] ? b : a));
  const kindAdvice = KIND_ADVICE[kind];
  if (kindAdvice && count >= 3 && count / r.overall.errors >= 0.3) {
    advice.push({
      title: kindAdvice.title,
      evidence: `${count} of your ${r.overall.errors} mistakes and blunders ${kindAdvice.what}.`,
      action: kindAdvice.action,
    });
  }

  const phase = PHASES.filter((p) => r.phases[p].moves >= 40).reduce<Phase | null>(
    (a, b) => (a && errorRate(r.phases[a]) >= errorRate(r.phases[b]) ? a : b),
    null,
  );
  if (phase && r.phases[phase].errors >= 3 && errorRate(r.phases[phase]) >= 1.25 * rate) {
    advice.push({
      title: `Work on your ${phase}`,
      evidence: `You make ${errorRate(r.phases[phase]).toFixed(1)} mistakes or blunders per 100 moves in the ${phase}, against ${rate.toFixed(1)} overall.`,
      action: PHASE_ADVICE[phase],
    });
  }

  const low = errorRate(r.lowTime);
  const normal = errorRate(r.normalTime);
  if (r.lowTime.moves >= 20 && r.lowTime.errors >= 3 && low >= 1.5 * normal) {
    advice.push({
      title: "Save time for the end",
      evidence: `With under a tenth of your time left you make ${low.toFixed(1)} mistakes or blunders per 100 moves, against ${normal.toFixed(1)} the rest of the time.`,
      action:
        "Play the opening faster and save your thinking for the two or three hardest moments. Time controls with an increment help too.",
    });
  } else if (r.lostOnTime >= 2 && r.lostOnTime / r.losses >= 0.2) {
    advice.push({
      title: "You're losing on the clock",
      evidence: `${r.lostOnTime} of your ${r.losses} losses were on time.`,
      action:
        "Try a slower time control, or one with an increment, while you work on deciding faster.",
    });
  }

  const opening = r.openings
    .filter((o) => o.games >= 5 && scorePercent(o) <= Math.min(40, scorePercent(r) - 10))
    .sort((a, b) => scorePercent(a) - scorePercent(b) || b.games - a.games)[0];
  if (opening) {
    advice.push({
      title: `Review the ${opening.name} as ${opening.color === "white" ? "White" : "Black"}`,
      evidence: `You scored ${pct(scorePercent(opening))} in ${opening.games} games with it, against ${pct(scorePercent(r))} overall.`,
      action:
        "Replay those games here and find where you first go wrong. If it keeps happening, try another opening for a few weeks.",
    });
  }
  return advice;
}

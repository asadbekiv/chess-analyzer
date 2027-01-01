import { Chess } from "chess.js";
import { winPercent } from "./analysis";
import type { GameSummary } from "./chesscom";
import type { Engine } from "./engine";
import type { Moment } from "./report";

const SOLVED_KEY = "chess-analyzer:v1:solved";
const DEPTH = 14;
/** A move may give up this many points of winning chances and still count. */
const TOLERANCE = 5;

/** A position from one of the player's games, just before they went wrong. */
export interface Puzzle {
  id: string;
  game: GameSummary;
  moment: Moment & { bestUci: string };
}

/** The player's mistakes and blunders as puzzles, costliest first. */
export function buildPuzzles(analyzed: { game: GameSummary; moments: Moment[] }[]): Puzzle[] {
  return analyzed
    .flatMap(({ game, moments }) =>
      moments.flatMap((moment) =>
        moment.bestUci
          ? [
              {
                id: `${game.id}#${moment.at}`,
                game,
                moment: { ...moment, bestUci: moment.bestUci },
              },
            ]
          : [],
      ),
    )
    .sort((a, b) => b.moment.loss - a.moment.loss);
}

export function loadSolved(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SOLVED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function saveSolved(solved: Set<string>) {
  try {
    localStorage.setItem(SOLVED_KEY, JSON.stringify([...solved]));
  } catch {
    // Storage is full or blocked; progress lasts until the page is closed.
  }
}

export interface Attempt {
  uci: string;
  san: string;
  /** The position once the move is played. */
  after: string;
}

/** The move as played, always promoting to a queen, or null if it's illegal. */
export function tryMove(fen: string, from: string, to: string): Attempt | null {
  try {
    const move = new Chess(fen).move({ from, to, promotion: "q" });
    return { uci: move.lan, san: move.san, after: move.after };
  } catch {
    return null;
  }
}

/** Whether a move other than the engine's favorite is about as good. */
export async function isGoodEnough(
  engine: Engine,
  fen: string,
  attempt: Attempt,
): Promise<boolean> {
  const before = await engine.evaluate(fen, DEPTH);
  const after = await engine.evaluate(attempt.after, DEPTH);
  const loss = winPercent(before.score) - winPercent(after.score);
  return (fen.split(" ")[1] === "w" ? loss : -loss) < TOLERANCE;
}

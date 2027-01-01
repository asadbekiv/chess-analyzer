import { Chess, type PieceSymbol, type Square } from "chess.js";
import { reviewMove, winPercent } from "./analysis";
import type { Evaluation } from "./engine";
import type { Ply } from "./game";

/** Best to worst, with book moves where the engine's opinion stops mattering. */
export const MOVE_CLASSES = [
  "brilliant",
  "great",
  "best",
  "excellent",
  "good",
  "book",
  "inaccuracy",
  "miss",
  "mistake",
  "blunder",
] as const;
export type MoveClass = (typeof MOVE_CLASSES)[number];

export interface ClassifiedMove {
  class: MoveClass;
  accuracy: number;
}

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** Material the side to move wins by trading on a square, if it trades well. */
function exchangeGain(fen: string, square: Square): number {
  const chess = new Chess(fen);
  const target = chess.get(square);
  if (!target) return 0;
  const capture = chess
    .moves({ verbose: true })
    .filter((m) => m.to === square)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece])[0];
  if (!capture) return 0;
  return Math.max(0, VALUE[target.type] - exchangeGain(capture.after, square));
}

/** Whether the move puts a piece where it can be won for clearly less than it's worth. */
function isSacrifice(ply: Ply): boolean {
  const square = ply.to as Square;
  const piece = new Chess(ply.after).get(square);
  if (!piece || piece.type === "p" || piece.type === "k") return false;
  const taken = new Chess(ply.before).get(square);
  return exchangeGain(ply.after, square) - (taken ? VALUE[taken.type] : 0) >= 2;
}

/**
 * Classifies move `i`, given the evaluations around it. The names follow
 * Chess.com's, but its exact rules aren't public, so results can differ.
 */
export function classifyMove(
  plies: Ply[],
  evals: (Evaluation | undefined)[],
  i: number,
  bookLength: number,
): ClassifiedMove | undefined {
  const ply = plies[i];
  const before = evals[i];
  const after = evals[i + 1];
  if (!before || !after) return undefined;

  const { loss, accuracy, judgement } = reviewMove(ply, before, after);
  const as = (c: MoveClass): ClassifiedMove => ({ class: c, accuracy });
  if (i < bookLength) return { class: "book", accuracy: 100 };

  /** Chances of the player who moved. */
  const chances = (e: Evaluation["score"]) =>
    ply.color === "w" ? winPercent(e) : 100 - winPercent(e);
  const had = chances(before.score);
  const has = chances(after.score);

  if (judgement === "mistake" || judgement === "blunder") {
    // Their opponent had just slipped, and this let them off without falling behind.
    const previous = evals[i - 1];
    const gift = previous ? had - chances(previous.score) : 0;
    return as(gift >= 10 && has >= 45 ? "miss" : judgement);
  }
  if (judgement) return as(judgement);

  const isBest = before.bestMove === ply.uci;
  /** Any other move would have been much worse. */
  const onlyMove =
    isBest && before.secondScore !== undefined && had - chances(before.secondScore) >= 15;
  // A sacrifice in a game that's won anyway isn't brilliant, just unnecessary.
  if ((onlyMove || (loss < 2 && had < 97)) && has >= 45 && isSacrifice(ply)) return as("brilliant");
  if (isBest) {
    const recapture = i > 0 && plies[i - 1].to === ply.to;
    const checkmate = after.score.type === "over";
    return as(onlyMove && !recapture && !checkmate && has >= 30 ? "great" : "best");
  }
  return as(loss < 2 ? "excellent" : "good");
}

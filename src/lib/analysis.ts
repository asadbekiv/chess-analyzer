import type { Evaluation, Score } from "./engine";
import type { Ply } from "./game";

export type Judgement = "inaccuracy" | "mistake" | "blunder";

export interface MoveReview {
  judgement?: Judgement;
  /** Winning chances given away, in percentage points. */
  loss: number;
  /** 0–100: how much of the winning chances the move kept. */
  accuracy: number;
}

/** White's winning chances, 0–100, using Lichess's published formula. */
export function winPercent(score: Score): number {
  switch (score.type) {
    case "over":
      return score.winner === "w" ? 100 : score.winner === "b" ? 0 : 50;
    case "mate":
      return score.value > 0 ? 100 : 0;
    case "cp": {
      const cp = Math.max(-1000, Math.min(1000, score.value));
      return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
    }
  }
}

/**
 * Judges a move by the winning chances it gave away, not raw centipawns:
 * dropping a pawn matters in an equal game and hardly at all when up a queen.
 */
export function reviewMove(ply: Ply, before: Evaluation, after: Evaluation): MoveReview {
  const sign = ply.color === "w" ? 1 : -1;
  const playedBest = before.bestMove?.slice(0, 4) === ply.from + ply.to;
  const loss = playedBest
    ? 0
    : Math.max(0, sign * (winPercent(before.score) - winPercent(after.score)));
  const accuracy = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
  const judgement =
    loss >= 15 ? "blunder" : loss >= 10 ? "mistake" : loss >= 5 ? "inaccuracy" : undefined;
  return { judgement, loss, accuracy };
}

export function formatScore(score: Score): string {
  switch (score.type) {
    case "over":
      return score.winner === "w" ? "1-0" : score.winner === "b" ? "0-1" : "½-½";
    case "mate":
      return `${score.value < 0 ? "-" : ""}M${Math.abs(score.value)}`;
    case "cp": {
      const pawns = (score.value / 100).toFixed(1);
      return score.value > 0 ? `+${pawns}` : pawns === "-0.0" ? "0.0" : pawns;
    }
  }
}

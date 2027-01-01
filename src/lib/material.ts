import { Chess, type Color, type PieceSymbol, type Square } from "chess.js";

export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAME: Record<PieceSymbol, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

/** One side's material minus the other's, in pawns. */
export function materialBalance(chess: Chess, color: Color): number {
  let sum = 0;
  for (const piece of chess.board().flat()) {
    if (piece) sum += piece.color === color ? PIECE_VALUE[piece.type] : -PIECE_VALUE[piece.type];
  }
  return sum;
}

/** Material the side to move wins by trading on a square, if it trades well. */
export function exchangeGain(fen: string, square: Square): number {
  const chess = new Chess(fen);
  const target = chess.get(square);
  if (!target) return 0;
  const capture = chess
    .moves({ verbose: true })
    .filter((m) => m.to === square)
    .sort((a, b) => PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece])[0];
  if (!capture) return 0;
  return Math.max(0, PIECE_VALUE[target.type] - exchangeGain(capture.after, square));
}

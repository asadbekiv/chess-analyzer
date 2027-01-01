import { Chess } from "chess.js";
import type { GameSummary } from "./chesscom";

export interface Ply {
  san: string;
  from: string;
  to: string;
  color: "w" | "b";
  before: string;
  after: string;
}

export interface ParsedGame {
  startFen: string;
  plies: Ply[];
}

export function parsePgn(pgn: string): ParsedGame {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const plies = chess
    .history({ verbose: true })
    .map(({ san, from, to, color, before, after }) => ({ san, from, to, color, before, after }));
  return { startFen: plies[0]?.before ?? chess.fen(), plies };
}

/** Builds a game from pasted PGN. Throws if it can't be read or has no moves. */
export function gameFromPgn(pgn: string): GameSummary {
  const chess = new Chess();
  chess.loadPgn(pgn.trim());
  if (chess.history().length === 0) throw new Error("No moves found");
  const h = chess.getHeaders();
  const player = (side: "White" | "Black") => ({
    name: h[side] && h[side] !== "?" ? h[side] : side,
    rating: Number(h[`${side}Elo`]) || undefined,
  });
  return { id: `pgn-${Date.now()}`, pgn: pgn.trim(), white: player("White"), black: player("Black") };
}

/** Moves numbered as on a scoresheet, whoever moves first. */
export function moveNumber(ply: Ply): number {
  return Number(ply.before.split(" ")[5]);
}

export function uciToSan(fen: string, uci: string): string {
  const move = new Chess(fen).move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4],
  });
  return move.san;
}

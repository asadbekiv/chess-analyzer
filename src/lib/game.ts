import { Chess } from "chess.js";
import type { GameSummary } from "./chesscom";

export interface Ply {
  san: string;
  from: string;
  to: string;
  /** The move in UCI form, e.g. "e7e8q". */
  uci: string;
  color: "w" | "b";
  before: string;
  after: string;
  /** Seconds left on the mover's clock after the move, when the PGN records it. */
  clock?: number;
}

export interface ParsedGame {
  startFen: string;
  plies: Ply[];
  /** Opening family, e.g. "Sicilian Defense", from Chess.com's PGN headers. */
  opening?: string;
}

export function parsePgn(pgn: string): ParsedGame {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const clocks = new Map(chess.getComments().map((c) => [c.fen, parseClock(c.comment)]));
  const plies = chess.history({ verbose: true }).map(({ san, from, to, lan, color, before, after }) => ({
    san,
    from,
    to,
    uci: lan,
    color,
    before,
    after,
    clock: clocks.get(after),
  }));
  return {
    startFen: plies[0]?.before ?? chess.fen(),
    plies,
    opening: openingFamily(chess.getHeaders().ECOUrl),
  };
}

function parseClock(comment: string): number | undefined {
  const m = comment.match(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : undefined;
}

/** ".../openings/Sicilian-Defense-Open-Najdorf-Variation-6.Be2" -> "Sicilian Defense" */
export function openingFamily(ecoUrl: string | undefined): string | undefined {
  const slug = ecoUrl?.split("/openings/")[1];
  if (!slug || slug === "Undefined") return undefined;
  const name = slug.replace(/-?\d+\..*$/, "").replaceAll("-", " ").trim();
  return name.match(/^.*?\b(Defense|Game|Opening|Gambit|Attack|System)\b/)?.[0] ?? (name || undefined);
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

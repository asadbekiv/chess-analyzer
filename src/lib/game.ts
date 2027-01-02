import { Chess } from "chess.js";
import type { Color, GameSummary } from "./chesscom";
import { parseTimeControl, type TimeControl } from "./clock";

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
  /** Seconds the mover took, when the clock times show it. */
  spent?: number;
}

export interface GameResult {
  winner: Color | "draw";
  /** How it ended, as one of Chess.com's codes, where that's known. */
  ending?: string;
}

export interface ParsedGame {
  /** Absent for a game that wasn't finished, or doesn't say. */
  result?: GameResult;
  startFen: string;
  plies: Ply[];
  /** Absent for daily games and when the PGN doesn't say. */
  timeControl?: TimeControl;
  /** Opening family, e.g. "Sicilian Defense", from Chess.com's PGN headers. */
  opening?: string;
}

export function parsePgn(pgn: string): ParsedGame {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const clocks = new Map(chess.getComments().map((c) => [c.fen, parseClock(c.comment)]));
  const header = chess.getHeaders().TimeControl;
  const timeControl = parseTimeControl(header);
  // Daily games reset the clock every move, so their times say little.
  const daily = header?.includes("/") ?? false;
  const plies: Ply[] = chess
    .history({ verbose: true })
    .map(({ san, from, to, lan, color, before, after }) => ({
      san,
      from,
      to,
      uci: lan,
      color,
      before,
      after,
      clock: daily ? undefined : clocks.get(after),
    }));
  plies.forEach((ply, i) => {
    const previous = i < 2 ? timeControl?.base : plies[i - 2].clock;
    if (ply.clock === undefined || previous === undefined) return;
    // Some sites don't count the first move, leaving the clock where it started.
    const untouched = i < 2 && ply.clock === previous;
    const spent = untouched ? 0 : previous + (timeControl?.increment ?? 0) - ply.clock;
    ply.spent = Math.max(0, spent);
  });
  return {
    result: readResult(chess),
    startFen: plies[0]?.before ?? chess.fen(),
    plies,
    timeControl,
    opening: openingFamily(chess.getHeaders().ECOUrl),
  };
}

/** From the final position, and from the headers for what the board doesn't show. */
function readResult(chess: Chess): GameResult | undefined {
  if (chess.isCheckmate()) {
    return { winner: chess.turn() === "w" ? "black" : "white", ending: "checkmated" };
  }
  if (chess.isStalemate()) return { winner: "draw", ending: "stalemate" };
  const { Result, Termination = "" } = chess.getHeaders();
  const winner = ({ "1-0": "white", "0-1": "black", "1/2-1/2": "draw" } as const)[Result ?? ""];
  if (!winner) return undefined;
  const says = (word: RegExp) => word.test(Termination);
  if (winner !== "draw") {
    const ending = says(/resign/i)
      ? "resigned"
      : says(/abandon/i)
        ? "abandoned"
        : says(/\bon time\b|time forfeit|timeout/i)
          ? "timeout"
          : undefined;
    return { winner, ending };
  }
  const ending = says(/time forfeit|timeout/i)
    ? "timevsinsufficient"
    : chess.isInsufficientMaterial()
      ? "insufficient"
      : chess.isThreefoldRepetition()
        ? "repetition"
        : chess.isDrawByFiftyMoves()
          ? "50move"
          : says(/agree/i)
            ? "agreed"
            : undefined;
  return { winner, ending };
}

function parseClock(comment: string): number | undefined {
  const m = comment.match(/\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : undefined;
}

/** ".../openings/Sicilian-Defense-Open-Najdorf-Variation-6.Be2" -> "Sicilian Defense" */
export function openingFamily(ecoUrl: string | undefined): string | undefined {
  const slug = ecoUrl?.split("/openings/")[1];
  if (!slug || slug === "Undefined") return undefined;
  const name = slug
    .replace(/-?\d+\..*$/, "")
    .replaceAll("-", " ")
    .trim();
  return (
    name.match(/^.*?\b(Defense|Game|Opening|Gambit|Attack|System)\b/)?.[0] ?? (name || undefined)
  );
}

/** Builds a game from pasted PGN. Throws if it can't be read or has no moves. */
export function gameFromPgn(pgn: string): GameSummary {
  const chess = new Chess();
  chess.loadPgn(pgn.trim());
  if (chess.history().length === 0) throw new Error("No moves found");
  const h = chess.getHeaders();
  const url = h.Link?.startsWith("https://www.chess.com/") ? h.Link : undefined;
  const player = (side: "White" | "Black") => {
    const name = h[side] && h[side] !== "?" ? h[side] : side;
    return { name, rating: Number(h[`${side}Elo`]) || undefined, account: url && name };
  };
  return {
    id: `pgn-${Date.now()}`,
    pgn: pgn.trim(),
    white: player("White"),
    black: player("Black"),
    url,
  };
}

/** Moves numbered as on a scoresheet, whoever moves first. */
export function moveNumber(ply: Ply): number {
  return Number(ply.before.split(" ")[5]);
}

export function isPromotion(ply: Ply): boolean {
  return ply.uci.length === 5;
}

export function uciToSan(fen: string, uci: string): string {
  const move = new Chess(fen).move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4],
  });
  return move.san;
}

/** What a pawn can become. */
export type Promotion = "q" | "r" | "b" | "n";

/** The move as played, or null if it's illegal. `promotion` matters only to a pawn's last step. */
export function tryMove(
  fen: string,
  from: string,
  to: string,
  promotion: Promotion = "q",
): Ply | null {
  try {
    const move = new Chess(fen).move({ from, to, promotion });
    const { san, lan, color, before, after } = move;
    return { san, from, to, uci: lan, color, before, after };
  } catch {
    return null;
  }
}

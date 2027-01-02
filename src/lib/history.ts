import { Chess } from "chess.js";
import type { GameSummary, Outcome } from "./chesscom";
import { openingFamily, type GameResult } from "./game";

/** How a game stood when it ended. */
export interface Ending {
  fen: string;
  lastMove?: { from: string; to: string };
  /** Full moves, as numbered on a scoresheet. */
  moves: number;
  opening?: string;
}

const endings = new WeakMap<GameSummary, Ending | null>();

/** Null if the game can't be read. Kept, since reading a long game takes a moment. */
export function readEnding(game: GameSummary): Ending | null {
  let ending = endings.get(game);
  if (ending === undefined) {
    ending = findEnding(game.pgn);
    endings.set(game, ending);
  }
  return ending;
}

function findEnding(pgn: string): Ending | null {
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    const fen = chess.fen();
    const opening = openingFamily(chess.getHeaders().ECOUrl);
    const last = chess.undo();
    return {
      fen,
      lastMove: last ? { from: last.from, to: last.to } : undefined,
      moves: last ? chess.moveNumber() : 0,
      opening,
    };
  } catch {
    return null;
  }
}

/**
 * Rating points each rated game won or lost the player, by game id. Chess.com
 * gives the rating after each game, so it's the step from the game before it at
 * the same speed; the oldest game at each speed has none. Takes games newest first.
 */
export function ratingChanges(games: GameSummary[]): Map<string, number> {
  const changes = new Map<string, number>();
  const last = new Map<string, number>();
  for (const game of games.toReversed()) {
    const rating = game.playerColor && game[game.playerColor].rating;
    if (!rating || !game.timeClass) continue;
    const before = last.get(game.timeClass);
    if (game.rated && before !== undefined) changes.set(game.id, rating - before);
    last.set(game.timeClass, rating);
  }
  return changes;
}

/** "+8", "−9" or "0", with a real minus sign. */
export function signed(change: number): string {
  return change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0";
}

/** The player's rating after each of their newest rated games at a speed, oldest first. */
export function recentRatings(games: GameSummary[], speed: string, count: number): number[] {
  return games
    .filter((g) => g.rated && g.timeClass === speed)
    .slice(0, count)
    .flatMap((g) => (g.playerColor && g[g.playerColor].rating) || [])
    .toReversed();
}

const OUTCOME: Record<Outcome, string> = { win: "Won", loss: "Lost", draw: "Draw" };
const HOW: Record<string, string> = {
  checkmated: "by checkmate",
  resigned: "by resignation",
  timeout: "on time",
  abandoned: "by abandonment",
  agreed: "by agreement",
  repetition: "by repetition",
  stalemate: "by stalemate",
  insufficient: "by insufficient material",
  "50move": "by the 50-move rule",
  timevsinsufficient: "on time, with too few pieces to win",
};

/** "Won by checkmate after 31 moves, playing White." */
export function describeResult(game: GameSummary, moves?: number): string {
  const how = game.ending && HOW[game.ending];
  return [
    game.outcome && OUTCOME[game.outcome],
    how && ` ${how}`,
    moves ? ` after ${moves} ${moves === 1 ? "move" : "moves"}` : "",
    game.playerColor && `, playing ${game.playerColor === "white" ? "White" : "Black"}`,
    ".",
  ]
    .filter(Boolean)
    .join("");
}

/** Who won, such as "You won" or "Draw", and how, such as "by checkmate". */
export function describeWinner(game: GameSummary, read?: GameResult) {
  // What Chess.com says comes first, as the moves alone don't always tell.
  const ending = game.ending ?? read?.ending;
  const how = ending && HOW[ending];
  const { playerColor: own } = game;
  const outcome: Outcome | undefined =
    game.outcome ??
    (read && (read.winner === "draw" ? "draw" : own && (read.winner === own ? "win" : "loss")));
  if (outcome === "draw") return { who: "Draw", how, outcome };
  if (outcome) return { who: outcome === "win" ? "You won" : "You lost", how, outcome };
  if (!read || read.winner === "draw") return undefined;
  return { who: `${game[read.winner].name} won`, how, outcome };
}

/** "Today", "Yesterday", "30 December", or "30 December 2025" when that's long ago. */
export function dayLabel(date: Date, now = new Date()): string {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  const recent = now.getTime() - date.getTime() < 180 * 24 * 60 * 60 * 1000;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: recent || date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

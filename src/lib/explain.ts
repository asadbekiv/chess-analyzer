import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";
import { winPercent } from "./analysis";
import type { Evaluation } from "./engine";
import type { Ply } from "./game";
import { exchangeGain, materialBalance, PIECE_NAME, PIECE_VALUE } from "./material";

/** How far to follow the engine's line: further ahead it gets speculative. */
const MAX_PLIES = 8;

interface Outcome {
  first?: Move;
  /** Material won or lost by `color` once the exchanges settle. */
  net: number;
  /** Pieces taken from `color`, and pieces it took, up to that point. */
  lost: PieceSymbol[];
  won: PieceSymbol[];
}

/** Plays out the engine's line and counts what it does to one side's material. */
function followLine(fen: string, line: string[], color: Color): Outcome {
  const chess = new Chess(fen);
  const start = materialBalance(chess, color);
  const outcome: Outcome = { net: 0, lost: [], won: [] };
  const lost: PieceSymbol[] = [];
  const won: PieceSymbol[] = [];

  const moves = line.slice(0, MAX_PLIES);
  for (const [i, uci] of moves.entries()) {
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    outcome.first ??= move;
    if (move.captured) (move.color === color ? won : lost).push(move.captured);

    const next = line[i + 1];
    const nextCaptures = next !== undefined && chess.get(next.slice(2, 4) as Square) !== undefined;
    if (nextCaptures && i + 1 < moves.length) continue;
    // Cut off in the middle of a trade: assume the other side takes back if it pays.
    const pending = nextCaptures || next === undefined ? exchangeGain(chess.fen(), move.to) : 0;
    outcome.net =
      materialBalance(chess, color) - start + (chess.turn() === color ? pending : -pending);
    outcome.lost = [...lost];
    outcome.won = [...won];
  }
  return outcome;
}

/** "a rook" when exactly that was won for nothing, otherwise just "material". */
function describeGain(taken: PieceSymbol[], given: PieceSymbol[], amount: number): string {
  if (taken.length === 1 && given.length === 0 && PIECE_VALUE[taken[0]] === amount) {
    return `a ${PIECE_NAME[taken[0]]}`;
  }
  return amount === 1 ? "a pawn" : "material";
}

/** Two valuable pieces of `color` hit at once by the piece that just moved. */
function findFork(after: string, by: Move, color: Color): string[] | null {
  const chess = new Chess(after);
  const attacker = chess.get(by.to);
  if (!attacker) return null;
  const targets = chess
    .board()
    .flat()
    .filter((p) => p !== null)
    .filter(
      (p) =>
        p.color === color &&
        p.type !== "p" &&
        chess.attackers(p.square, by.color).includes(by.to) &&
        (PIECE_VALUE[p.type] > PIECE_VALUE[attacker.type] ||
          chess.attackers(p.square, color).length === 0),
    )
    .sort((a, b) => PIECE_VALUE[b.type] - PIECE_VALUE[a.type]);
  return targets.length >= 2 ? targets.slice(0, 2).map((p) => PIECE_NAME[p.type]) : null;
}

const STANDINGS = ["losing", "worse", "equal", "better", "winning"] as const;

function standing(chances: number): number {
  return chances < 20 ? 0 : chances < 40 ? 1 : chances <= 60 ? 2 : chances <= 80 ? 3 : 4;
}

const article = (word: string) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`);

/**
 * Says in a sentence why a weak move is weak, from the engine's reply to it and
 * the line it preferred. `whose` is how to refer to the mover's pieces: "your",
 * "their" or "White's".
 */
export function explainMove(
  ply: Ply,
  previous: Ply | undefined,
  before: Evaluation,
  after: Evaluation,
  whose: string,
): string {
  const sign = ply.color === "w" ? 1 : -1;
  const chances = (e: Evaluation) =>
    ply.color === "w" ? winPercent(e.score) : 100 - winPercent(e.score);

  if (after.score.type === "over") return "It ends the game in a draw.";
  if (after.score.type === "mate" && sign * after.score.value < 0) {
    return `It allows checkmate in ${Math.abs(after.score.value)}.`;
  }

  const best = followLine(ply.before, before.line, ply.color);
  if (
    before.score.type === "mate" &&
    sign * before.score.value > 0 &&
    after.score.type !== "mate"
  ) {
    const moves = Math.abs(before.score.value);
    return moves === 1
      ? `It misses checkmate with ${best.first?.san}.`
      : `It misses a forced checkmate in ${moves}, starting with ${best.first?.san}.`;
  }

  const played = followLine(ply.before, [ply.uci, ...after.line], ply.color);
  const reply = followLine(ply.after, after.line.slice(0, 1), ply.color).first;

  // Only blame the move for losses the better move would have avoided.
  if (reply && played.net <= -1 && best.net - played.net >= 1) {
    const what = describeGain(played.lost, played.won, -played.net);
    if (reply.captured) {
      const piece = PIECE_NAME[reply.captured];
      const undefended =
        !reply.isEnPassant() && new Chess(ply.after).attackers(reply.to, ply.color).length === 0;
      if (reply.to === ply.to) {
        return undefended
          ? `It puts ${whose} ${piece} on ${reply.to} with nothing defending it, and ${reply.san} takes it.`
          : `It puts ${whose} ${piece} on ${reply.to}, where ${reply.san} ${what === `a ${piece}` && played.won.length === 0 ? "takes it" : `wins ${what}`}.`;
      }
      return undefended
        ? `It leaves ${whose} ${piece} on ${reply.to} undefended, and ${reply.san} takes it.`
        : `It allows ${reply.san}, which wins ${what}.`;
    }
    const fork = played.net <= -2 && findFork(reply.after, reply, ply.color);
    return fork
      ? `It allows ${reply.san}, which attacks ${whose} ${fork[0]} and ${fork[1]} at once.`
      : `It allows ${reply.san}, which wins ${what}.`;
  }

  if (best.first && best.net >= 1 && best.net - played.net >= 1) {
    const { san, captured, to } = best.first;
    if (captured && previous?.to === to && previous.san.includes("x")) {
      return `It misses ${san}, which takes back the ${PIECE_NAME[captured]}.`;
    }
    return `It misses ${san}, which wins ${describeGain(best.won, best.lost, best.net)}.`;
  }

  const from = STANDINGS[standing(chances(before))];
  const to = STANDINGS[standing(chances(after))];
  if (from !== to) return `It turns ${article(from)} position into ${article(to)} one.`;
  return from === "losing" || from === "worse"
    ? "It makes a difficult position harder."
    : from === "equal"
      ? "It gives the opponent easier play."
      : "It gives away part of the advantage.";
}

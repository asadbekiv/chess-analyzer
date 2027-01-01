import type { Color } from "@/lib/chesscom";
import type { MoveClass } from "@/lib/classify";

/** `many` is the heading used when counting them. */
export const MOVE_STYLE: Record<MoveClass, { sign: string; color: string; label: string; many: string }> = {
  brilliant: { sign: "!!", color: "#0c7f79", label: "a brilliant sacrifice", many: "Brilliant" },
  great: { sign: "!", color: "#2f62a8", label: "a great move", many: "Great" },
  best: { sign: "★", color: "#2f7d3b", label: "the best move", many: "Best" },
  excellent: { sign: "✓", color: "#4d7a2a", label: "excellent", many: "Excellent" },
  good: { sign: "●", color: "#5c7166", label: "a good move", many: "Good" },
  book: { sign: "B", color: "#86633f", label: "a book move", many: "Book" },
  inaccuracy: { sign: "?!", color: "#8a6400", label: "an inaccuracy", many: "Inaccuracies" },
  miss: { sign: "✕", color: "#a8406e", label: "a missed chance", many: "Misses" },
  mistake: { sign: "?", color: "#b04e0f", label: "a mistake", many: "Mistakes" },
  blunder: { sign: "??", color: "#b3261e", label: "a blunder", many: "Blunders" },
};

export function MoveBadge({ type, className = "" }: { type: MoveClass; className?: string }) {
  const { sign, color } = MOVE_STYLE[type];
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold leading-none text-white ${className}`}
      style={{ backgroundColor: color }}
    >
      {sign}
      {"\uFE0E"}
    </span>
  );
}

/** The move's sign, on the corner of the square it went to. */
export function BoardBadge({ square, type, orientation }: { square: string; type: MoveClass; orientation: Color }) {
  const file = square.charCodeAt(0) - 97;
  const rank = Number(square[1]) - 1;
  const column = orientation === "white" ? file : 7 - file;
  const row = orientation === "white" ? 7 - rank : rank;
  return (
    <div
      className="pointer-events-none absolute z-10"
      // Kept inside the board on the top row and right-hand column.
      style={{
        left: `min(${(column + 1) * 12.5}%, 100% - 16px)`,
        top: `${Math.max(row * 12.5, 2.5)}%`,
        transform: "translate(-50%, -50%)",
      }}
    >
      <MoveBadge type={type} className="size-6 text-xs shadow ring-2 ring-white sm:size-7 sm:text-sm" />
    </div>
  );
}

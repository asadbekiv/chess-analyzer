"use client";

import { Chessboard } from "react-chessboard";
import { BOARD_COLORS } from "@/lib/board";
import { BoardBadge } from "./MoveBadge";

/** Morphy's "Opera Game", Paris 1858, one of the best-known games ever played. */
export const EXAMPLE_PGN = `[White "Paul Morphy"]
[Black "Duke Karl and Count Isouard"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6
9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6
15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const STEPS = [
  ["Load your games", "Enter your Chess.com username above, or paste a PGN from anywhere."],
  ["See every move judged", "From brilliant to blunder, with the better move shown on the board."],
  ["Practice your mistakes", "Get a report on your habits and replay the positions you got wrong."],
];

export function Welcome({ onExample }: { onExample: () => void }) {
  return (
    <div className="card grid items-center gap-8 p-6 sm:p-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div>
        <h2 className="text-3xl font-semibold tracking-tight text-balance">
          Find out where your games slip away
        </h2>
        <ol className="mt-6 space-y-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-3">
              <span
                aria-hidden
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-ink"
              >
                {i + 1}
              </span>
              <span>
                <strong className="font-medium">{title}</strong>
                <span className="block text-sm text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ol>
        <button
          onClick={onExample}
          className="mt-6 rounded-md border border-accent px-4 py-2 font-medium text-accent hover:bg-bg"
        >
          Try a famous game
        </button>
        <p className="mt-3 text-sm text-muted">
          Free, with no account. Everything is analyzed on your own device.
        </p>
      </div>
      <div aria-hidden inert className="board relative mx-auto w-full max-w-88">
        <Chessboard
          options={{
            id: "welcome",
            position: "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b - - 0 1",
            allowDragging: false,
            allowDrawingArrows: false,
            squareStyles: { d8: { backgroundColor: "#2f7d3b99" }, d1: { backgroundColor: "#2f7d3b99" } },
            ...BOARD_COLORS,
          }}
        />
        <BoardBadge square="d8" type="best" orientation="white" />
      </div>
    </div>
  );
}

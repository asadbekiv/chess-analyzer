"use client";

import { Board } from "./Board";
import { BoardBadge } from "./MoveBadge";

/** Morphy's "Opera Game", Paris 1858, one of the best-known games ever played. */
export const EXAMPLE_PGN = `[White "Paul Morphy"]
[Black "Duke Karl and Count Isouard"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6
9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6
15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

const STEPS = [
  {
    title: "Load your games",
    text: "Enter your Chess.com username above, or paste a PGN from anywhere.",
    style: "tile-deep",
  },
  {
    title: "See every move judged",
    text: "From brilliant to blunder, with the better move shown on the board.",
    style: "tile-sun",
  },
  {
    title: "Practice your mistakes",
    text: "Get a report on your habits and replay the positions you got wrong.",
    style: "tile-leaf",
  },
];

const HIGHLIGHTS = { d8: "#2f7d3b99", d1: "#2f7d3b99" };

export function Welcome({ onExample }: { onExample: () => void }) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_30rem]">
      <div className="tile flex flex-col items-start justify-center gap-5 sm:p-10">
        <h2 className="text-4xl leading-[1.08] font-extrabold tracking-tight text-balance sm:text-5xl">
          Find out where your games slip away
        </h2>
        <p className="text-muted">
          Free, with no account. Everything is analyzed on your own device.
        </p>
        <button
          onClick={onExample}
          className="rounded-full bg-accent px-6 py-3 font-bold text-accent-ink"
        >
          Try a famous game
        </button>
      </div>
      <div className="card p-2 sm:p-4">
        <div aria-hidden inert className="board relative">
          <Board
            orientation="white"
            highlights={HIGHLIGHTS}
            options={{
              id: "welcome",
              position: "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b - - 0 1",
              allowDragging: false,
              allowDrawingArrows: false,
            }}
          />
          <BoardBadge square="d8" type="best" orientation="white" />
        </div>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3 lg:col-span-2">
        {STEPS.map(({ title, text, style }) => (
          <li key={title} className={`tile ${style}`}>
            <h3 className="text-xl leading-tight font-extrabold tracking-tight">{title}</h3>
            <p className="mt-2 text-sm">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

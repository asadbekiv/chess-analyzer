"use client";

import { Board } from "./Board";
import { BoardBadge, MOVE_STYLE } from "./MoveBadge";
import { GamesAnalyzed } from "./GamesAnalyzed";

/** 50. Nxe6 from the example game, which holds the balance. */
const POSITION = "8/3Q2bk/4N2p/p5p1/P5P1/1P5P/3p1PK1/4q3 b - - 0 50";
const HIGHLIGHTS = { d8: `${MOVE_STYLE.great.color}99`, e6: `${MOVE_STYLE.great.color}99` };

interface Props {
  /** The box to connect an account with, and how that is going. */
  connect: React.ReactNode;
  onExample: () => void;
}

export function Welcome({ connect, onExample }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_30rem]">
      <div className="tile flex flex-col items-start justify-center gap-5 sm:p-10">
        <h2 className="text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl">
          Find the mistakes in your chess games
        </h2>
        <p className="text-lg text-muted">Type your Chess.com username. Free, no password.</p>
        {connect}
        <button
          onClick={onExample}
          className="text-left font-semibold underline underline-offset-4"
        >
          Or see the game that made Sindarov world champion
        </button>
      </div>
      {/* Above the board on phones, where it would otherwise be out of sight. */}
      <GamesAnalyzed className="lg:order-last lg:col-span-2" />
      <div className="card p-2 sm:p-4">
        <div aria-hidden inert className="board relative">
          <Board
            orientation="white"
            highlights={HIGHLIGHTS}
            options={{
              id: "welcome",
              position: POSITION,
              allowDragging: false,
              allowDrawingArrows: false,
            }}
          />
          <BoardBadge square="e6" type="great" orientation="white" />
        </div>
      </div>
    </div>
  );
}

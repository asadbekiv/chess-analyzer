"use client";

import { Board } from "./Board";
import { BoardBadge, MOVE_STYLE } from "./MoveBadge";
import { GamesAnalyzed } from "./GamesAnalyzed";

const STEPS = [
  {
    title: "Load your games",
    text: "Connect your Chess.com username once, or paste a PGN from anywhere.",
  },
  {
    title: "See every move judged",
    text: "From brilliant to blunder, with the better move shown on the board.",
  },
  {
    title: "Practice your mistakes",
    text: "Get a report on your habits and replay the positions you got wrong.",
  },
];

/** 50. Nxe6 from the example game, which holds the balance. */
const POSITION = "8/3Q2bk/4N2p/p5p1/P5P1/1P5P/3p1PK1/4q3 b - - 0 50";
const HIGHLIGHTS = { d8: `${MOVE_STYLE.great.color}99`, e6: `${MOVE_STYLE.great.color}99` };

interface Props {
  /** The box to connect an account with, and how that is going. */
  connect: React.ReactNode;
  onLookUp: () => void;
  onExample: () => void;
}

export function Welcome({ connect, onLookUp, onExample }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_30rem]">
      <div className="tile flex flex-col items-start justify-center gap-5 sm:p-10">
        <h2 className="text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl">
          Find out where your games slip away
        </h2>
        <p className="text-muted">
          Connect your Chess.com username and your games load by themselves every time. Free, with
          no password. Everything is analyzed on your own device.
        </p>
        {connect}
        <button onClick={onLookUp} className="text-left font-semibold underline underline-offset-4">
          Just looking? Search for any player
        </button>
        <button
          onClick={onExample}
          className="text-left font-semibold underline underline-offset-4"
        >
          Or see the game that made Sindarov world champion
        </button>
      </div>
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
      <GamesAnalyzed className="lg:col-span-2" />
      <ol className="grid gap-3 sm:grid-cols-3 lg:col-span-2">
        {STEPS.map(({ title, text }) => (
          <li key={title} className="tile">
            <h3 className="text-xl leading-tight font-bold tracking-tight">{title}</h3>
            <p className="mt-2 text-sm text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

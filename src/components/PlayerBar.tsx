"use client";

import type { Color, GameSummary } from "@/lib/chesscom";
import { formatClock } from "@/lib/clock";
import { Avatar } from "./Avatar";
import { Paint } from "./Paint";

interface Props {
  game: GameSummary;
  color: Color;
  /** Seconds left at the position on the board. */
  clock?: number;
  /** Whether it's this player's turn, so their clock is the one running. */
  toMove: boolean;
}

/** A player's picture, name, rating and clock, as shown beside the board. */
export function PlayerBar({ game, color, clock, toMove }: Props) {
  const { name, rating, account } = game[color];
  return (
    <div className="flex items-center gap-3 px-1">
      <span aria-hidden className="relative shrink-0">
        <Avatar key={name} name={name} account={account} className="size-10" />
        <span className="absolute -right-1 -bottom-1 size-3.5 overflow-hidden rounded-full border-2 border-muted">
          <Paint color={color === "white" ? "#ffffff" : "#000000"} />
        </span>
      </span>
      <p className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-bold">{name}</span>
        {rating && <span className="text-sm text-muted">{rating}</span>}
      </p>
      {clock !== undefined && (
        <p
          className={`rounded-md px-3 py-1.5 font-bold tabular-nums ${toMove ? "bg-ink text-bg" : "bg-raised"}`}
        >
          <span className="sr-only">Time left: </span>
          {formatClock(clock)}
        </p>
      )}
    </div>
  );
}

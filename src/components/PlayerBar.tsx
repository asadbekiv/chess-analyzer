"use client";

import { useEffect, useState } from "react";
import { fetchAvatar, type Color, type GameSummary } from "@/lib/chesscom";
import { formatClock } from "@/lib/clock";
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
      <Avatar key={name} name={name} account={account} color={color} />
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

function Avatar({ name, account, color }: { name: string; account?: string; color: Color }) {
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    if (!account) return;
    let current = true;
    void fetchAvatar(account).then((url) => {
      if (current) setSrc(url);
    });
    return () => {
      current = false;
    };
  }, [account]);

  return (
    <span aria-hidden className="relative size-10 shrink-0">
      <span className="flex size-full items-center justify-center overflow-hidden rounded-md bg-raised font-bold">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- a static site has no image optimizer
          <img
            src={src}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setSrc(undefined)}
            className="size-full object-cover"
          />
        ) : (
          name[0]?.toUpperCase()
        )}
      </span>
      <span className="absolute -right-1 -bottom-1 size-3.5 overflow-hidden rounded-full border-2 border-muted">
        <Paint color={color === "white" ? "#ffffff" : "#000000"} />
      </span>
    </span>
  );
}

"use client";

import { useGamesAnalyzed } from "@/lib/games-analyzed";

/** How many games all visitors have analyzed. Nothing where it's unknown. */
export function GamesAnalyzed({ className = "" }: { className?: string }) {
  const total = useGamesAnalyzed();
  if (total === null) return null;
  return (
    <p
      aria-busy={total === undefined}
      className={`tile flex flex-wrap items-baseline gap-x-3 sm:px-5 ${className}`}
    >
      <strong className="text-3xl leading-tight tracking-tight tabular-nums sm:text-4xl sm:leading-tight">
        {total?.toLocaleString("en-US") ?? "–"}
      </strong>{" "}
      <span className="text-muted">
        {total === 1 ? "game" : "games"} analyzed on this site with Stockfish
      </span>
    </p>
  );
}

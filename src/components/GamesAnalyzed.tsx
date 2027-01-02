"use client";

import { useEffect, useState } from "react";
import { useGamesAnalyzed } from "@/lib/games-analyzed";

const FIRST_COUNT_MS = 1400;
const NEXT_COUNT_MS = 500;

/** What was last on screen, so that it only counts up from zero once per visit. */
let drawn = 0;
/** The total that `drawn` is on its way to. */
let target: number | undefined;

/** Runs up to the total, and tells how many games were just added to it. */
function useCountUp(total: number | null | undefined) {
  const [shown, setShown] = useState(drawn);
  const [added, setAdded] = useState<{ games: number; total: number }>();

  useEffect(() => {
    if (typeof total !== "number") return;
    const from = drawn;
    const before = target;
    target = total;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const length = still ? 0 : before === undefined ? FIRST_COUNT_MS : NEXT_COUNT_MS;
    const start = performance.now();
    const step = (now: number) => {
      const part = length ? Math.min(Math.max((now - start) / length, 0), 1) : 1;
      // Slows down towards the end.
      drawn = Math.round(from + (total - from) * (1 - (1 - part) ** 3));
      setShown(drawn);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    let frame = requestAnimationFrame((now) => {
      if (before !== undefined && total > before) setAdded({ games: total - before, total });
      step(now);
    });
    return () => cancelAnimationFrame(frame);
  }, [total]);

  return { shown, added };
}

/** How many games all visitors have analyzed. Nothing where it's unknown. */
export function GamesAnalyzed({ className = "" }: { className?: string }) {
  const total = useGamesAnalyzed();
  const { shown, added } = useCountUp(total);
  if (total === null) return null;
  return (
    <p
      aria-busy={total === undefined}
      className={`tile flex flex-wrap items-baseline gap-x-3 sm:px-5 ${className}`}
    >
      <strong
        // A new key plays the animations again.
        key={added?.total}
        data-total={total?.toLocaleString("en-US")}
        className={`count relative text-5xl leading-tight font-bold tracking-tight tabular-nums ${added ? "count-added" : ""} ${total === undefined ? "invisible" : ""}`}
      >
        {shown.toLocaleString("en-US")}
        {added && (
          <span aria-hidden className="count-plus text-xl tracking-normal">
            +{added.games.toLocaleString("en-US")}
          </span>
        )}
      </strong>{" "}
      <span className="text-lg">
        {total === 1 ? "game" : "games"} analyzed on this site with Stockfish
      </span>
    </p>
  );
}

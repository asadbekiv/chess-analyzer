"use client";

import { useEffect, useState } from "react";
import { fetchRatings, RATED_SPEEDS, type Ratings } from "@/lib/chesscom";

/** The player's rating at each speed. Give it a new key for another player. */
export function AccountRatings({ account }: { account: string }) {
  const [ratings, setRatings] = useState<Ratings | "failed">();

  useEffect(() => {
    let current = true;
    fetchRatings(account).then(
      (found) => current && setRatings(found),
      () => current && setRatings("failed"),
    );
    return () => {
      current = false;
    };
  }, [account]);

  if (ratings === "failed") {
    return <p className="text-sm text-muted">Your ratings couldn&apos;t be loaded.</p>;
  }
  return (
    <dl aria-busy={!ratings} className="grid grid-cols-3 gap-x-4 md:gap-x-9">
      {RATED_SPEEDS.map((speed) => {
        const rating = ratings?.[speed];
        return (
          <div key={speed}>
            <dt className="text-sm text-muted">{speed[0].toUpperCase() + speed.slice(1)}</dt>
            <dd className="text-2xl leading-tight font-bold tracking-tight tabular-nums">
              {rating?.now ?? "–"}
            </dd>
            {/* Keeps its height while loading, so the page doesn't jump. */}
            <dd className="min-h-5 text-sm text-muted">
              {rating?.best ? `Best ${rating.best}` : ratings && !rating ? "Not rated" : ""}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

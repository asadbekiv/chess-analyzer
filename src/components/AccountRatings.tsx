"use client";

import { useEffect, useState } from "react";
import {
  fetchRatings,
  RATED_SPEEDS,
  type GameSummary,
  type Ratings,
  type SpeedRating,
} from "@/lib/chesscom";
import { recentRatings, signed } from "@/lib/history";

/** How many games back the graphs go. */
const GRAPH_GAMES = 20;
/** Keeps a line's height while there's nothing to say on it, so the page doesn't jump. */
const BLANK = "\u00a0";

interface Props {
  account: string;
  /** Undefined while they load. */
  games?: GameSummary[];
}

/** The player's rating at each speed, and where it's heading. Give it a new key for another player. */
export function AccountRatings({ account, games }: Props) {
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

  return (
    <section
      aria-label="Ratings"
      aria-busy={!ratings}
      className="tile grid divide-y divide-line lg:grid-cols-3 lg:divide-x lg:divide-y-0 lg:py-4.5"
    >
      {RATED_SPEEDS.map((speed) => (
        <Speed
          key={speed}
          name={speed[0].toUpperCase() + speed.slice(1)}
          rating={ratings === "failed" ? undefined : ratings?.[speed]}
          // One more than the games counted: the rating before the first of them.
          recent={games && recentRatings(games, speed, GRAPH_GAMES + 1)}
          loading={!ratings}
          failed={ratings === "failed"}
        />
      ))}
    </section>
  );
}

interface SpeedProps {
  name: string;
  rating?: SpeedRating;
  recent?: number[];
  loading: boolean;
  failed: boolean;
}

function Speed({ name, rating, recent, loading, failed }: SpeedProps) {
  // The newest game tells the rating too, should Chess.com not answer.
  const now = rating?.now ?? recent?.at(-1);
  const played = recent ? recent.length - 1 : 0;
  const record = rating?.record;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-3 first:pt-0 last:pb-0 lg:grid-cols-[auto_minmax(0,1fr)] lg:px-6 lg:py-0 lg:first:pl-1 lg:last:pr-1">
      <h3 className="text-sm text-muted lg:text-base lg:font-semibold lg:text-ink">{name}</h3>
      <p className="row-start-2 text-3xl leading-tight font-bold tracking-tight tabular-nums lg:text-4xl lg:leading-tight">
        {now ?? "–"}
      </p>
      <p className="row-start-3 text-sm text-muted lg:col-start-2 lg:row-start-1 lg:text-right">
        {rating?.best
          ? `Best ${rating.best}`
          : failed
            ? now
              ? "From your last game"
              : "Couldn\u2019t be loaded"
            : !loading && now === undefined
              ? "Not rated"
              : BLANK}
      </p>
      <p className="col-start-2 row-start-3 text-right text-sm text-muted lg:row-start-2 lg:text-left">
        {played > 0 && recent ? (
          <>
            <strong className="text-ink">{signed(recent.at(-1)! - recent[0])}</strong> in {played}{" "}
            {played === 1 ? "game" : "games"}
          </>
        ) : (
          (recent && now !== undefined && "No recent games") || BLANK
        )}
      </p>
      <div className="col-start-2 row-span-2 row-start-1 h-11 w-36 self-center justify-self-end sm:w-64 lg:col-span-2 lg:col-start-1 lg:row-span-1 lg:row-start-3 lg:mt-3 lg:h-12 lg:w-full">
        {recent && played > 0 && <Trend values={recent} />}
      </div>
      <p className="hidden text-sm text-muted lg:col-span-2 lg:row-start-4 lg:mt-3 lg:block">
        {record ? `${record.win} won, ${record.draw} drawn, ${record.loss} lost` : BLANK}
      </p>
    </div>
  );
}

/** A line without numbers, as the text beside it gives them. */
function Trend({ values }: { values: number[] }) {
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  const x = (i: number) => (100 * i) / (values.length - 1);
  const y = (value: number) => (range ? 100 - (100 * (value - low)) / range : 50);
  return (
    <div aria-hidden className="h-full p-1.5">
      <div className="relative size-full">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <polyline
            points={values.map((value, i) => `${x(i)},${y(value)}`).join(" ")}
            fill="none"
            className="stroke-mark"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          className="absolute left-full size-2 -translate-1/2 rounded-full bg-mark ring-2 ring-panel"
          style={{ top: `${y(values.at(-1)!)}%` }}
        />
      </div>
    </div>
  );
}

"use client";

import { useSiteTotals, type Totals } from "@/lib/site-totals";

const LABELS: [keyof Totals, string][] = [
  ["games", "games"],
  ["moves", "moves"],
  ["errors", "mistakes and blunders"],
];

/** "48,760", and "1.3M" from a million, as phones have no room for more. */
function format(total: number): string {
  return total < 1_000_000
    ? total.toLocaleString("en-US")
    : total.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 });
}

/** What all visitors have analyzed. Nothing where it's unknown. */
export function SiteTotals({ className = "" }: { className?: string }) {
  const totals = useSiteTotals();
  if (totals === null) return null;
  return (
    <section aria-label="Site totals" aria-busy={!totals} className={`tile sm:p-5 ${className}`}>
      <h3 className="font-semibold">Analyzed by all visitors so far</h3>
      <dl className="mt-2.5 grid grid-cols-3 divide-x divide-line">
        {LABELS.map(([key, label]) => (
          <div key={key} className="flex flex-col-reverse justify-end px-2 first:pl-0 sm:px-7">
            <dt className="text-sm leading-snug text-muted">{label}</dt>
            <dd className="text-lg leading-tight font-bold tracking-tight tabular-nums sm:text-4xl sm:leading-tight">
              {totals ? format(totals[key]) : "–"}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted">
        Only these totals are counted, never names or games.
      </p>
    </section>
  );
}

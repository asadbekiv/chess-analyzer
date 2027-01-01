"use client";

import { useEffect, useRef } from "react";
import type { Judgement, MoveReview } from "@/lib/analysis";
import { moveNumber, type Ply } from "@/lib/game";

const GLYPH: Record<Judgement, string> = { inaccuracy: "?!", mistake: "?", blunder: "??" };

interface Props {
  plies: Ply[];
  reviews: MoveReview[];
  at: number;
  onSelect: (at: number) => void;
}

export function MoveList({ plies, reviews, at, onSelect }: Props) {
  const list = useRef<HTMLDivElement>(null);

  // Scroll only the list, never the page, to keep the current move in view.
  useEffect(() => {
    const box = list.current;
    const move = box?.querySelector<HTMLElement>("[aria-current]");
    if (!box) return;
    if (!move) {
      box.scrollTop = 0;
      return;
    }
    const top = move.offsetTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + move.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top + move.offsetHeight - box.clientHeight;
    }
  }, [at]);

  return (
    <div
      ref={list}
      className="relative grid max-h-96 grid-cols-[3rem_1fr_1fr] overflow-y-auto rounded-lg border border-line bg-panel p-2 text-sm"
    >
      {plies.map((ply, i) => {
        const judgement = reviews[i]?.judgement;
        const active = at === i + 1;
        return (
          <div key={i} className="contents">
            {(ply.color === "w" || i === 0) && (
              <span className="col-start-1 px-2 py-1 text-muted tabular-nums">{moveNumber(ply)}.</span>
            )}
            <button
              onClick={() => onSelect(i + 1)}
              aria-current={active || undefined}
              style={judgement && !active ? { color: `var(--${judgement})` } : undefined}
              className={`rounded px-2 py-1 text-left font-medium ${ply.color === "b" ? "col-start-3" : "col-start-2"} ${active ? "bg-accent text-accent-ink" : "hover:bg-bg"}`}
            >
              {ply.san}
              {judgement && (
                <>
                  <span aria-hidden>{GLYPH[judgement]}</span>
                  <span className="sr-only"> ({judgement})</span>
                </>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import type { ClassifiedMove } from "@/lib/classify";
import { formatSpent } from "@/lib/clock";
import { moveNumber, type Ply } from "@/lib/game";
import { MOVE_STYLE, MoveBadge } from "./MoveBadge";

interface Props {
  plies: Ply[];
  moves: (ClassifiedMove | undefined)[];
  at: number;
  onSelect: (at: number) => void;
}

export function MoveList({ plies, moves, at, onSelect }: Props) {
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
      className="relative grid max-h-96 lg:max-h-[calc(100dvh-17rem)] grid-cols-[2.25rem_1fr_1fr] overflow-y-auto text-sm"
    >
      {plies.map((ply, i) => {
        const type = moves[i]?.class;
        const active = at === i + 1;
        return (
          <div key={i} className="contents">
            {(ply.color === "w" || i === 0) && (
              <span className="col-start-1 py-2 text-muted sm:py-1 tabular-nums">
                {moveNumber(ply)}.
              </span>
            )}
            <button
              onClick={() => onSelect(i + 1)}
              aria-current={active || undefined}
              className={`flex min-w-0 items-center gap-1.5 rounded px-1.5 py-2 text-left sm:py-1 font-medium ${ply.color === "b" ? "col-start-3" : "col-start-2"} ${active ? "bg-soft" : "hover:bg-raised"}`}
            >
              {type && <MoveBadge type={type} className="size-5 text-[0.65rem]" />}
              {ply.san}
              {ply.spent !== undefined && (
                <span
                  className={`ml-auto pl-1 text-xs font-normal whitespace-nowrap tabular-nums ${active ? "" : "text-muted"}`}
                >
                  {formatSpent(ply.spent)}
                </span>
              )}
              {type && <span className="sr-only">, {MOVE_STYLE[type].label}</span>}
            </button>
          </div>
        );
      })}
    </div>
  );
}

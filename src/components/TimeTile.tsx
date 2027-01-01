"use client";

import type { Color, GameSummary } from "@/lib/chesscom";
import { formatSpent } from "@/lib/clock";
import { moveNumber, type Ply } from "@/lib/game";

interface Props {
  game: GameSummary;
  plies: Ply[];
  at: number;
  onSelect: (at: number) => void;
}

/** How long each player thought, move by move: the player above the line, the opponent below. */
export function TimeTile({ game, plies, at, onSelect }: Props) {
  const mine: Color = game.playerColor ?? "white";
  const timed = plies.flatMap((ply, i) =>
    ply.spent === undefined ? [] : [{ ply, at: i + 1, spent: ply.spent }],
  );
  if (timed.length === 0) return null;

  const first = moveNumber(plies[0]);
  const columns = moveNumber(plies[plies.length - 1]) - first + 1;
  const longest = Math.max(1, ...timed.map((t) => t.spent));
  const sides = ([mine, mine === "white" ? "black" : "white"] as Color[]).map((color, i) => {
    const own = timed.filter((t) => t.ply.color === color[0]);
    const total = own.reduce((sum, t) => sum + t.spent, 0);
    return {
      color,
      name: game.playerColor ? ["You", "Opponent"][i] : game[color].name,
      total,
      average: own.length ? total / own.length : 0,
      slowest: own.length ? own.reduce((a, b) => (b.spent > a.spent ? b : a)) : undefined,
      fill: i === 0 ? "fill-accent" : "fill-[#8d9299]",
      swatch: i === 0 ? "bg-accent" : "bg-[#8d9299]",
    };
  });

  function pick(e: React.MouseEvent<HTMLElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const column = Math.floor(((e.clientX - box.left) / box.width) * columns);
    const above = e.clientY < box.top + box.height / 2;
    const color = sides[above ? 0 : 1].color[0];
    const hit = timed.find((t) => t.ply.color === color && moveNumber(t.ply) - first === column);
    if (hit) onSelect(hit.at);
  }

  return (
    <section className="tile">
      <h3 className="text-sm font-bold">Time per move</h3>
      <p className="text-sm text-muted">
        {sides[0].name} above the line, {game.playerColor ? "your opponent" : sides[1].name} below.
        Tap a bar to go to that move.
      </p>
      <div className="mt-3 h-28 cursor-pointer touch-manipulation" onClick={pick}>
        <svg
          role="img"
          aria-label="Graph of time spent on each move"
          viewBox={`0 0 ${columns} 100`}
          preserveAspectRatio="none"
          className="size-full"
        >
          {timed.map(({ ply, at: n, spent }) => {
            const side = ply.color === mine[0] ? 0 : 1;
            const height = Math.max(1.5, (spent / longest) * 48);
            return (
              <g key={n}>
                {n === at && (
                  <rect
                    x={moveNumber(ply) - first}
                    y={side === 0 ? 0 : 50}
                    width={1}
                    height={50}
                    className="fill-soft opacity-60"
                  />
                )}
                <rect
                  x={moveNumber(ply) - first + 0.14}
                  y={side === 0 ? 49.5 - height : 50.5}
                  width={0.72}
                  height={height}
                  className={sides[side].fill}
                />
              </g>
            );
          })}
        </svg>
      </div>
      <table className="mt-3 w-full text-sm">
        <thead className="text-muted">
          <tr>
            <td />
            {["Total", "Average", "Longest"].map((label) => (
              <th key={label} scope="col" className="pb-1 pl-2 text-right font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {sides.map((s) => (
            <tr key={s.color}>
              <th scope="row" className="max-w-0 w-2/5 py-1 text-left font-semibold">
                <span className="flex items-center gap-2">
                  <span aria-hidden className={`size-3 shrink-0 rounded-sm ${s.swatch}`} />
                  <span className="truncate">{s.name}</span>
                </span>
              </th>
              <td className="pl-2 text-right">{formatSpent(s.total)}</td>
              <td className="pl-2 text-right">{formatSpent(s.average)}</td>
              <td className="pl-2 text-right">
                {s.slowest && (
                  <button
                    onClick={() => onSelect(s.slowest!.at)}
                    aria-label={`Longest think by ${s.name}: ${formatSpent(s.slowest.spent)} on ${s.slowest.ply.san}. Show it`}
                    className="font-bold underline decoration-line underline-offset-4 hover:decoration-ink"
                  >
                    {formatSpent(s.slowest.spent)}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

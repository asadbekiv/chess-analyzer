"use client";

import { winPercent } from "@/lib/analysis";
import type { Color, GameSummary } from "@/lib/chesscom";
import { MOVE_CLASSES, type ClassifiedMove, type MoveClass } from "@/lib/classify";
import type { Evaluation } from "@/lib/engine";
import { moveNumber, type Ply } from "@/lib/game";
import { gameRating } from "@/lib/rating";
import { MOVE_STYLE, MoveBadge } from "./MoveBadge";
import { Paint } from "./Paint";

interface Props {
  game: GameSummary;
  plies: Ply[];
  /** Every move of the finished analysis. */
  moves: (ClassifiedMove | undefined)[];
}

function movesOf(color: Color, { plies, moves }: Props): ClassifiedMove[] {
  return moves.filter((m, i) => m && plies[i].color === color[0]) as ClassifiedMove[];
}

/** Both players side by side: accuracy, how many moves of each kind, and game rating. */
export function GameTable({
  onShow,
  ...props
}: Props & { onShow: (color: Color, type: MoveClass) => void }) {
  const { game } = props;
  const sides = (game.playerColor === "black" ? ["black", "white"] : ["white", "black"]) as Color[];
  const players = sides.map((color) => {
    const own = movesOf(color, props);
    const accuracy = own.length
      ? own.reduce((sum, m) => sum + m.accuracy, 0) / own.length
      : undefined;
    return {
      color,
      own,
      accuracy: accuracy === undefined ? "–" : `${Math.round(accuracy)}%`,
      rating:
        accuracy === undefined
          ? "–"
          : (gameRating(accuracy, own.length, game[color].rating) ?? "–"),
    };
  });
  const headline = "text-right text-2xl leading-tight font-bold tracking-tight";
  return (
    <table className="w-full table-fixed text-sm tabular-nums">
      <thead>
        <tr className="align-bottom">
          <td />
          {players.map(({ color }) => (
            <th
              key={color}
              scope="col"
              className="w-[30%] pl-2 text-right font-semibold wrap-break-word"
            >
              <span
                aria-hidden
                className="mr-2 inline-block size-3 overflow-hidden rounded-full border-2 border-muted align-[-0.05em]"
              >
                <Paint color={color === "white" ? "#ffffff" : "#000000"} />
              </span>
              {!game.playerColor
                ? game[color].name
                : color === game.playerColor
                  ? "You"
                  : "Opponent"}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr className="border-b border-line">
          <th scope="row" className="py-2 text-left text-base font-bold">
            Accuracy
          </th>
          {players.map((p) => (
            <td key={p.color} className={headline}>
              {p.accuracy}
            </td>
          ))}
        </tr>
      </tbody>
      <tbody className="before:block before:h-1.5 after:block after:h-1.5">
        {MOVE_CLASSES.map((type) => (
          <tr key={type}>
            <th scope="row" className="py-1 text-left font-medium">
              <span className="flex items-center gap-2">
                <MoveBadge type={type} className="size-5 text-[0.65rem]" />
                {MOVE_STYLE[type].many}
              </span>
            </th>
            {players.map(({ color, own }) => {
              const count = own.filter((m) => m.class === type).length;
              return (
                <td key={color} className="text-right">
                  {count > 0 ? (
                    <button
                      onClick={() => onShow(color, type)}
                      aria-label={`${MOVE_STYLE[type].many} by ${game[color].name}: ${count}. Show next`}
                      className="py-1 pl-4 font-bold underline decoration-line underline-offset-4 hover:decoration-ink"
                    >
                      {count}
                    </button>
                  ) : (
                    <span className="text-muted">0</span>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
      <tbody>
        <tr className="border-t border-line">
          <th scope="row" className="py-2 text-left text-base font-bold">
            Game rating <span className="text-sm font-medium text-muted">(estimate)</span>
          </th>
          {players.map((p) => (
            <td key={p.color} className={headline}>
              {p.rating}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

/** Moves worth a dot on the graph. */
const NOTABLE = new Set<MoveClass>(["brilliant", "great", "miss", "mistake", "blunder"]);

interface GraphProps extends Props {
  evals: (Evaluation | undefined)[];
  at: number;
  onSelect: (at: number) => void;
}

/** Winning chances through the game. Up is good for the player, or for White. */
export function AdvantageGraph({ game, plies, moves, evals, at, onSelect }: GraphProps) {
  const side = game.playerColor ?? "white";
  const end = plies.length;
  const x = (i: number) => (100 * i) / end;
  const y = (i: number) => {
    const white = winPercent(evals[i]!.score);
    return side === "white" ? 100 - white : white;
  };
  const points = evals.map((_, i) => `${x(i)},${y(i)}`).join(" ");
  return (
    <section className="flex flex-1 flex-col">
      {/* Takes whatever height the table leaves. */}
      <div
        className="relative min-h-36 flex-1 cursor-pointer touch-manipulation"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const share = (e.clientX - box.left) / box.width;
          onSelect(Math.max(0, Math.min(end, Math.round(share * end))));
        }}
      >
        <svg
          role="img"
          aria-label="Graph of winning chances by move. Click it to go to a move."
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <polygon points={`0,100 ${points} 100,100`} className="fill-soft opacity-60" />
          <g fill="none" vectorEffect="non-scaling-stroke">
            <path
              d="M0 50H100"
              className="stroke-muted opacity-50"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={`M${x(at)} 0V100`}
              className="stroke-ink"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
            <polyline
              points={points}
              className="stroke-mark"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        </svg>
        {moves.map(
          (move, i) =>
            move &&
            NOTABLE.has(move.class) && (
              <span
                key={i}
                aria-hidden
                className="pointer-events-none absolute size-3 -translate-1/2 rounded-full border-2 border-panel"
                style={{
                  left: `${x(i + 1)}%`,
                  top: `${y(i + 1)}%`,
                  backgroundColor: MOVE_STYLE[move.class].color,
                }}
              />
            ),
        )}
      </div>
      <div className="flex justify-between gap-2 pt-1.5 text-sm text-muted">
        <span>Move {moveNumber(plies[0])}</span>
        <h3>Who was winning (higher = {game.playerColor ? "you" : "White"})</h3>
        <span>Move {moveNumber(plies[end - 1])}</span>
      </div>
    </section>
  );
}

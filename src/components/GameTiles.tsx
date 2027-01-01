"use client";

import { winPercent } from "@/lib/analysis";
import type { Color, GameSummary } from "@/lib/chesscom";
import { MOVE_CLASSES, type ClassifiedMove, type MoveClass } from "@/lib/classify";
import type { Evaluation } from "@/lib/engine";
import type { Ply } from "@/lib/game";
import { gameRating } from "@/lib/rating";
import { MOVE_STYLE, MoveBadge } from "./MoveBadge";

interface Props {
  game: GameSummary;
  plies: Ply[];
  /** Every move of the finished analysis. */
  moves: (ClassifiedMove | undefined)[];
}

const COLORS: Color[] = ["white", "black"];

function movesOf(color: Color, { plies, moves }: Props): ClassifiedMove[] {
  return moves.filter((m, i) => m && plies[i].color === color[0]) as ClassifiedMove[];
}

/** Accuracy and game rating: the player's own large, the opponent's below. */
export function ScoreTiles(props: Props) {
  const { game } = props;
  const mine: Color = game.playerColor ?? "white";
  const sides = [mine, mine === "white" ? "black" : "white"] as Color[];
  const [me, other] = sides.map((color) => {
    const own = movesOf(color, props);
    if (!own.length) return { accuracy: "–", rating: "–" };
    const accuracy = own.reduce((sum, m) => sum + m.accuracy, 0) / own.length;
    return {
      accuracy: `${Math.round(accuracy)}%`,
      rating: String(gameRating(accuracy, own.length, game[color].rating) ?? "–"),
    };
  });
  const isPlayers = game.playerColor !== undefined;
  const otherName = isPlayers ? "Opponent" : game[sides[1]].name;
  const tiles = [
    { label: "accuracy", mine: me.accuracy, other: other.accuracy, note: "", style: "tile-deep" },
    {
      label: "game rating",
      mine: me.rating,
      other: other.rating,
      note: "estimate",
      style: "tile-sun",
    },
  ];
  return tiles.map((t) => (
    <section key={t.label} className={`tile ${t.style} flex flex-col`}>
      <h3 className="text-sm font-bold">
        {isPlayers ? `Your ${t.label}` : t.label[0].toUpperCase() + t.label.slice(1)}
        {t.note && <span className="font-medium"> ({t.note})</span>}
      </h3>
      {!isPlayers && <p className="truncate text-sm">{game[mine].name}</p>}
      <p className="text-4xl leading-tight font-extrabold tracking-tight tabular-nums sm:text-5xl">
        {t.mine}
      </p>
      <p className="mt-auto flex gap-1 pt-1 text-sm">
        <span className="truncate">{otherName}</span>
        <strong className="tabular-nums">{t.other}</strong>
      </p>
    </section>
  ));
}

/** How many moves of each kind each player made. */
export function MoveCounts({
  onShow,
  ...props
}: Props & { onShow: (color: Color, type: MoveClass) => void }) {
  const { game } = props;
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr>
          <th scope="col" className="w-[54%] pb-2 text-left text-sm font-bold">
            Moves
          </th>
          {COLORS.map((color) => (
            <th key={color} scope="col" className="truncate pb-2 pl-1 text-right font-semibold">
              {game.playerColor ? (game.playerColor === color ? "You" : "Opp.") : game[color].name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {MOVE_CLASSES.map((type) => (
          <tr key={type}>
            <th scope="row" className="py-1 text-left font-medium">
              <span className="flex items-center gap-2">
                <MoveBadge type={type} className="size-5 text-[0.65rem]" />
                {MOVE_STYLE[type].many}
              </span>
            </th>
            {COLORS.map((color) => {
              const count = movesOf(color, props).filter((m) => m.class === type).length;
              return (
                <td key={color} className="py-1 text-right">
                  {count > 0 ? (
                    <button
                      onClick={() => onShow(color, type)}
                      aria-label={`${MOVE_STYLE[type].many} by ${game[color].name}: ${count}. Show next`}
                      className="font-bold underline decoration-line underline-offset-4 hover:decoration-ink"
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
    <section className="tile">
      <h3 className="text-sm font-bold">Who was winning</h3>
      <p className="text-sm text-muted">
        {game.playerColor
          ? "Higher means you were ahead."
          : `Higher means ${game.white.name} was ahead.`}{" "}
        Tap to go to a move.
      </p>
      <div
        className="relative mt-3 h-28 cursor-pointer touch-manipulation"
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const share = (e.clientX - box.left) / box.width;
          onSelect(Math.max(0, Math.min(end, Math.round(share * end))));
        }}
      >
        <svg
          role="img"
          aria-label="Graph of winning chances by move"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="size-full overflow-visible"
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
              className="stroke-accent"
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
    </section>
  );
}

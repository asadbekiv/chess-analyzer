"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GameSummary, Outcome } from "@/lib/chesscom";
import { dayLabel, describeResult, ratingChanges, readEnding } from "@/lib/history";
import { useNearScreen } from "@/lib/use-near-screen";
import { Avatar } from "./Avatar";
import { StaticBoard } from "./Board";

const OUTCOMES: Record<Outcome, { label: string; className: string }> = {
  win: { label: "Won", className: "text-win" },
  loss: { label: "Lost", className: "text-blunder" },
  draw: { label: "Draw", className: "text-muted" },
};
const SPEEDS = ["rapid", "blitz", "bullet", "daily"];
/** How long the pointer rests on a game before it's previewed, so that passing over others doesn't count. */
const POINT_MS = 80;
const LAST_MOVE = "rgb(235 190 60 / 0.55)";

interface Props {
  games: GameSummary[];
  username: string;
  onSelect: (game: GameSummary) => void;
  /** Shows only this many, without filters or a preview beside the list. */
  newest?: number;
  onLoadOlder?: () => void;
  loading?: boolean;
}

export function GameList({ games, username, onSelect, newest, onLoadOlder, loading }: Props) {
  const [outcome, setOutcome] = useState<Outcome>();
  const [speed, setSpeed] = useState<string>();
  const [pointedAt, setPointedAt] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const changes = useMemo(() => ratingChanges(games), [games]);

  if (games.length === 0) {
    return <p className="text-sm text-muted">{username} has no standard chess games yet.</p>;
  }

  const full = newest === undefined;
  const speeds = SPEEDS.filter((s) => games.some((g) => g.timeClass === s));
  const shown = games
    .filter((g) => (!outcome || g.outcome === outcome) && (!speed || g.timeClass === speed))
    .slice(0, newest);
  const previewed = shown.find((g) => g.id === pointedAt) ?? shown[0];

  return (
    <section
      aria-label={`Games by ${username}`}
      className={
        full
          ? "grid grid-cols-1 items-start gap-x-6 lg:grid-cols-[minmax(0,1fr)_clamp(19rem,38%,27rem)]"
          : ""
      }
    >
      <div className="min-w-0">
        {full && (
          <div role="group" aria-label="Show only" className="mb-3 flex flex-wrap gap-2">
            <Chip
              on={!outcome && !speed}
              onClick={() => {
                setOutcome(undefined);
                setSpeed(undefined);
              }}
            >
              All
            </Chip>
            {(["win", "loss", "draw"] as const).map((o) => (
              <Chip
                key={o}
                on={outcome === o}
                onClick={() => setOutcome(outcome === o ? undefined : o)}
              >
                {OUTCOMES[o].label}
              </Chip>
            ))}
            {speeds.length > 1 &&
              speeds.map((s) => (
                <Chip
                  key={s}
                  on={speed === s}
                  onClick={() => setSpeed(speed === s ? undefined : s)}
                >
                  {s[0].toUpperCase() + s.slice(1)}
                </Chip>
              ))}
          </div>
        )}
        {shown.length === 0 && (
          <p className="tile text-sm text-muted">None of the games loaded so far match.</p>
        )}
        <ul className="space-y-0.5">
          {shown.map((game) => (
            <li key={game.id}>
              <GameRow
                game={game}
                change={changes.get(game.id)}
                previewed={full && game === previewed}
                // The preview has the board on wide screens.
                boardClassName={full ? "lg:hidden" : ""}
                onClick={() => onSelect(game)}
                onPoint={() => {
                  clearTimeout(timer.current);
                  timer.current = setTimeout(() => setPointedAt(game.id), POINT_MS);
                }}
                onLeave={() => clearTimeout(timer.current)}
                onFocus={() => setPointedAt(game.id)}
              />
            </li>
          ))}
        </ul>
        {onLoadOlder && (
          <button
            onClick={onLoadOlder}
            disabled={loading}
            className="mt-3 w-full rounded-lg bg-raised px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {loading ? "Loading…" : "Load older games"}
          </button>
        )}
      </div>
      {full && previewed && (
        <Preview
          game={previewed}
          change={changes.get(previewed.id)}
          onOpen={() => onSelect(previewed)}
        />
      )}
    </section>
  );
}

function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold ${on ? "bg-accent text-accent-ink" : "bg-raised"}`}
    >
      {children}
    </button>
  );
}

const opponentOf = (game: GameSummary) => (game.playerColor === "white" ? game.black : game.white);

function Result({
  game,
  change,
  className = "",
}: {
  game: GameSummary;
  change?: number;
  className?: string;
}) {
  const outcome = game.outcome && OUTCOMES[game.outcome];
  return (
    <span className="shrink-0 text-right">
      {outcome && (
        <span className={`block font-bold ${outcome.className} ${className}`}>{outcome.label}</span>
      )}
      {change !== undefined && (
        <span className="block text-sm font-semibold tabular-nums">
          <span className="sr-only">Rating change </span>
          {change > 0 ? `+${change}` : change < 0 ? `−${-change}` : "0"}
        </span>
      )}
    </span>
  );
}

interface RowProps {
  game: GameSummary;
  change?: number;
  previewed: boolean;
  boardClassName: string;
  onClick: () => void;
  onPoint: () => void;
  onLeave: () => void;
  onFocus: () => void;
}

function GameRow(props: RowProps) {
  const { game, change, previewed, boardClassName, onClick, onPoint, onLeave, onFocus } = props;
  const opponent = opponentOf(game);
  return (
    <button
      onClick={onClick}
      onMouseEnter={onPoint}
      onMouseLeave={onLeave}
      onFocus={onFocus}
      className={`flex w-full items-center gap-3 rounded-lg p-2 text-left leading-snug -outline-offset-2 hover:bg-raised ${previewed ? "lg:bg-raised" : ""}`}
    >
      <SmallBoard game={game} className={boardClassName} />
      <Avatar name={opponent.name} account={opponent.account} className="size-9 lg:size-10" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">
          {opponent.name} <span className="font-normal text-muted">{opponent.rating}</span>
        </span>
        <span className="block text-sm text-muted">
          {[game.endedAt && dayLabel(game.endedAt), game.timeClass].filter(Boolean).join(", ")}
        </span>
      </span>
      <Result game={game} change={change} />
    </button>
  );
}

/** How the game ended. Read only once it's about to be on screen, as a list can be long. */
function SmallBoard({ game, className }: { game: GameSummary; className: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const near = useNearScreen(box);
  return (
    <span
      ref={box}
      aria-hidden
      className={`block size-15 shrink-0 overflow-hidden rounded bg-raised ${className}`}
    >
      {near && <FinalBoard game={game} />}
    </span>
  );
}

function FinalBoard({ game }: { game: GameSummary }) {
  const ending = readEnding(game);
  const highlights = useMemo(
    () =>
      ending?.lastMove && {
        [ending.lastMove.from]: LAST_MOVE,
        [ending.lastMove.to]: LAST_MOVE,
      },
    [ending],
  );
  if (!ending) return null;
  return (
    <StaticBoard
      fen={ending.fen}
      orientation={game.playerColor ?? "white"}
      highlights={highlights}
    />
  );
}

/** The game pointed at, beside the list on wide screens. */
function Preview({
  game,
  change,
  onOpen,
}: {
  game: GameSummary;
  change?: number;
  onOpen: () => void;
}) {
  const opponent = opponentOf(game);
  const box = useRef<HTMLElement>(null);
  // Never, where it's hidden, so a phone doesn't read games for nothing.
  const near = useNearScreen(box);
  const ending = near ? readEnding(game) : null;
  return (
    <aside
      ref={box}
      aria-label="Preview"
      className="sticky top-6 hidden w-full max-w-[calc(100dvh-16rem)] min-w-64 justify-self-end lg:block"
    >
      <div className="mb-3 flex items-center gap-3.5">
        <Avatar
          key={game.id}
          name={opponent.name}
          account={opponent.account}
          className="size-14 text-2xl"
        />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-xl leading-tight font-bold tracking-tight">
            {opponent.name}
          </h3>
          <p className="text-muted">{opponent.rating}</p>
        </div>
        <Result game={game} change={change} className="text-xl leading-tight" />
      </div>
      <div className="aspect-square overflow-hidden rounded-lg bg-raised">
        {near && <FinalBoard game={game} />}
      </div>
      <p className="mt-3 truncate font-semibold">{ending?.opening ?? "Final position"}</p>
      <p className="text-sm text-muted">{describeResult(game, ending?.moves)}</p>
      <button
        onClick={onOpen}
        className="mt-3.5 w-full rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink"
      >
        Review this game
      </button>
    </aside>
  );
}

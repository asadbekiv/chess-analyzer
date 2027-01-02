import type { GameSummary, Outcome } from "@/lib/chesscom";
import { Avatar } from "./Avatar";

const OUTCOME: Record<Outcome, { label: string; className: string }> = {
  win: { label: "Won", className: "text-ink" },
  loss: { label: "Lost", className: "text-blunder" },
  draw: { label: "Drew", className: "text-muted" },
};

interface Props {
  games: GameSummary[];
  username: string;
  onSelect: (game: GameSummary) => void;
  onLoadOlder?: () => void;
  loading: boolean;
}

export function GameList({ games, username, onSelect, onLoadOlder, loading }: Props) {
  if (games.length === 0) {
    return <p className="text-sm text-muted">{username} has no standard chess games yet.</p>;
  }
  return (
    <section aria-label={`Games by ${username}`} className="card overflow-hidden">
      <ul className="divide-y divide-line overflow-y-auto">
        {games.map((game) => {
          const opponent = game.playerColor === "white" ? game.black : game.white;
          const outcome = game.outcome && OUTCOME[game.outcome];
          return (
            <li key={game.id}>
              <button
                onClick={() => onSelect(game)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left -outline-offset-2 hover:bg-raised"
              >
                <Avatar name={opponent.name} account={opponent.account} className="size-10" />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2">
                    <span className="truncate font-medium">
                      {opponent.name}{" "}
                      <span className="font-normal text-muted">({opponent.rating})</span>
                    </span>
                    {outcome && (
                      <span className={`font-medium ${outcome.className}`}>{outcome.label}</span>
                    )}
                  </span>
                  <span className="flex justify-between gap-2 text-xs text-muted">
                    <span>
                      {game.timeClass}, as {game.playerColor}
                    </span>
                    <span>{game.endedAt?.toLocaleDateString()}</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {onLoadOlder && (
        <button
          onClick={onLoadOlder}
          disabled={loading}
          className="w-full border-t border-line px-5 py-2.5 text-sm font-medium -outline-offset-2 disabled:opacity-50"
        >
          {loading ? "Loading…" : "Load older games"}
        </button>
      )}
    </section>
  );
}

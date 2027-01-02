"use client";

import type { GameSummary } from "@/lib/chesscom";
import type { PlayerGames } from "@/lib/use-player-games";
import { AccountRatings } from "./AccountRatings";
import { Avatar } from "./Avatar";
import { GameList } from "./GameList";
import { GamesAnalyzed } from "./GamesAnalyzed";

const NEWEST = 5;

interface Props {
  account: string;
  results: PlayerGames | null;
  /** Shown while there are no results. */
  status: React.ReactNode;
  onOpenGame: (game: GameSummary) => void;
  onShow: (view: "games" | "report" | "practice") => void;
  onExample: () => void;
  onDisconnect: () => void;
}

/** The home page once an account is connected. */
export function AccountHome(props: Props) {
  const { account, results, status, onOpenGame, onShow, onExample, onDisconnect } = props;
  return (
    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <GamesAnalyzed className="lg:col-span-2" />
      <section className="tile flex items-center gap-3 sm:gap-4 lg:col-span-2">
        <Avatar
          key={account}
          name={account}
          account={account}
          className="size-12 text-2xl sm:size-14"
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-bold tracking-tight wrap-break-word sm:text-2xl">
            {account}
          </h2>
          <p className="text-sm text-muted">Chess.com account</p>
        </div>
        <button
          onClick={onDisconnect}
          className="shrink-0 rounded-lg bg-raised px-4 py-2 text-sm font-semibold"
        >
          Disconnect
        </button>
      </section>
      <div className="lg:col-span-2">
        <AccountRatings key={account} account={account} games={results?.games} />
      </div>
      <section className="space-y-3">
        <div className="flex items-baseline justify-between px-1 pt-2">
          <h3 className="text-xl font-bold tracking-tight">Newest games</h3>
          <button onClick={() => onShow("games")} className="text-sm font-semibold underline">
            See all games
          </button>
        </div>
        {status}
        {results && (
          <GameList
            games={results.games}
            newest={NEWEST}
            username={results.username}
            onSelect={onOpenGame}
          />
        )}
      </section>
      <div className="space-y-3 lg:pt-12">
        <section className="tile space-y-3">
          <h3 className="text-xl font-bold tracking-tight">Your report</h3>
          <p className="text-sm text-muted">See what costs you the most points.</p>
          <button
            onClick={() => onShow("report")}
            className="w-full rounded-lg bg-accent px-5 py-2.5 font-bold text-accent-ink"
          >
            Open report
          </button>
        </section>
        <section className="tile space-y-3">
          <h3 className="text-xl font-bold tracking-tight">Practice</h3>
          <p className="text-sm text-muted">Replay the positions you got wrong.</p>
          <button
            onClick={() => onShow("practice")}
            className="w-full rounded-lg bg-raised px-5 py-2.5 font-bold"
          >
            Practice mistakes
          </button>
        </section>
        <button onClick={onExample} className="px-1 text-left text-sm font-semibold underline">
          See the game that made Sindarov world champion
        </button>
      </div>
    </div>
  );
}

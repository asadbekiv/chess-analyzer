"use client";

import { useEffect, useState } from "react";
import { rememberAccount } from "@/lib/accounts";
import type { GameSummary } from "@/lib/chesscom";
import { assetUrl } from "@/lib/assets";
import { exampleGame } from "@/lib/example";
import { gameFromPgn } from "@/lib/game";
import { readMyAccount, saveMyAccount, useMyAccount } from "@/lib/my-account";
import { usePlayerGames, type PlayerGames } from "@/lib/use-player-games";
import { AccountHome } from "./AccountHome";
import { GameList } from "./GameList";
import { GameViewer } from "./GameViewer";
import { Nav, type View } from "./Nav";
import { ReportPanel } from "./ReportPanel";
import { SearchBar } from "./SearchBar";
import { Welcome } from "./Welcome";
import type { Moment } from "@/lib/report";

interface Selection {
  game: GameSummary;
  /** Set when opened from the report, to start at that mistake. */
  moment?: Moment;
  /** Where "Back" leads. */
  from: View;
}

export function Analyzer() {
  const [view, setView] = useState<View>("home");
  /** Which of the two the report panel shows, kept while another screen is open. */
  const [practicing, setPracticing] = useState(false);
  const [selected, setSelected] = useState<Selection | null>(null);
  /** The visitor's own account, and another player being looked up, if any. */
  const me = useMyAccount();
  const mine = usePlayerGames();
  const other = usePlayerGames();
  const [name, setName] = useState("");
  const player = name ? other : mine;
  const { results, loading } = player;
  const [pgn, setPgn] = useState("");
  const [pgnError, setPgnError] = useState<string | null>(null);

  // A connected account's games load by themselves.
  const loadMine = mine.load;
  useEffect(() => {
    const saved = readMyAccount();
    if (saved) void loadMine(saved);
  }, [loadMine]);

  // Each screen starts at its top, like a page of its own.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, selected]);

  function show(to: View) {
    setView(to);
    if (to === "report" || to === "practice") setPracticing(to === "practice");
  }

  function open(game: GameSummary, moment?: Moment) {
    setSelected({ game, moment, from: view });
    show("games");
  }

  function navigate(to: View) {
    // A second press on "Games" leaves the open game for the list.
    if (to === "games" && view === "games") setSelected(null);
    show(to);
  }

  function keepAsMine(found: PlayerGames) {
    saveMyAccount(found.username);
    rememberAccount(found.username);
  }

  /** Only accounts that exist are connected. */
  async function connect(account: string) {
    setName("");
    other.set(null);
    const found = await mine.load(account);
    if (found) keepAsMine(found);
  }

  function disconnect() {
    saveMyAccount(null);
    mine.set(null);
    setSelected(null);
  }

  function showMine() {
    setName("");
    other.set(null);
  }

  async function search(account: string) {
    setSelected(null);
    if (account.toLowerCase() === me?.toLowerCase()) return showMine();
    setName(account);
    const found = await other.load(account);
    if (found) rememberAccount(found.username);
  }

  function openPgn(e: React.FormEvent) {
    e.preventDefault();
    try {
      open(gameFromPgn(pgn));
      setPgnError(null);
    } catch {
      setPgnError("That PGN couldn't be read. Paste the full text of one game.");
    }
  }

  const playing = view === "games" && selected;
  const searchBar = (
    <SearchBar
      // Starts empty again after going back to one's own games.
      key={name ? "other" : "mine"}
      current={name}
      onSearch={(account) => void search(account)}
      placeholder={me ? "Look up any player" : undefined}
    />
  );
  const connectBar = <SearchBar onSearch={(account) => void connect(account)} action="Connect" />;
  const statusOf = (source: typeof mine) => (
    <>
      {source.error && (
        <div role="alert" className="tile flex flex-wrap items-center gap-3 text-sm text-blunder">
          <p className="flex-1">{source.error}</p>
          {me && source === mine && !mine.results && (
            <button
              onClick={() => void mine.load(me)}
              className="rounded-lg bg-raised px-4 py-2 font-semibold text-ink"
            >
              Try again
            </button>
          )}
        </div>
      )}
      {source.loading && !source.results && (
        <p role="status" className="tile text-sm text-muted">
          Loading games…
        </p>
      )}
    </>
  );
  const status = statusOf(player);

  return (
    <div className="lg:flex">
      <h1 className="sr-only">Chess Analyzer</h1>
      <Nav
        view={view}
        onChange={navigate}
        account={me}
        onAccount={() => {
          showMine();
          setSelected(null);
          show("games");
        }}
      />
      <main className="min-w-0 flex-1 pb-20 lg:pb-0">
        {/* Stays mounted on other screens, so an analysis carries on. */}
        {selected && (
          <div hidden={!playing}>
            <GameViewer
              key={`${selected.game.id}:${selected.moment?.at ?? ""}`}
              game={selected.game}
              moment={selected.moment}
              active={view === "games"}
              onBack={() => {
                setSelected(null);
                show(selected.from);
              }}
            />
          </div>
        )}
        <div hidden={!!playing} className="mx-auto max-w-6xl space-y-3 px-3 py-4 sm:px-6 lg:py-6">
          {view === "home" &&
            (me ? (
              <AccountHome
                account={me}
                results={mine.results}
                status={statusOf(mine)}
                onOpenGame={(game) => open(game)}
                onShow={(to) => {
                  showMine();
                  if (to === "games") setSelected(null);
                  show(to);
                }}
                onExample={() => open(exampleGame())}
                onDisconnect={disconnect}
              />
            ) : (
              <Welcome
                connect={
                  <div className="w-full max-w-xl space-y-3">
                    {connectBar}
                    {statusOf(mine)}
                  </div>
                }
                onLookUp={() => show("games")}
                onExample={() => open(exampleGame())}
              />
            ))}
          {view !== "home" && name && (me || results) && (
            <section
              aria-label="Whose games these are"
              className="tile flex flex-wrap items-center justify-between gap-3"
            >
              <p className="text-sm">
                {me ? "Looking at " : "Is this you? "}
                <strong>{results?.username ?? name}</strong>
              </p>
              <button
                onClick={() => {
                  if (!me && results) {
                    // Keeps what's loaded, and a report that may be running.
                    mine.set(results);
                    keepAsMine(results);
                    setName("");
                  } else showMine();
                }}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-bold text-accent-ink"
              >
                {me ? "Back to my games" : "Connect this account"}
              </button>
            </section>
          )}
          {view === "games" && (
            <>
              <h2 className="text-2xl font-bold tracking-tight">Games</h2>
              {searchBar}
              {status}
              {results && (
                <GameList
                  key={results.username}
                  games={results.games}
                  username={results.username}
                  onSelect={(game) => open(game)}
                  onLoadOlder={
                    results.older.length > 0
                      ? () => void player.load(results.username, results)
                      : undefined
                  }
                  loading={loading}
                />
              )}
              <details className="tile">
                <summary className="cursor-pointer text-sm font-bold">Paste a game (PGN)</summary>
                <form onSubmit={openPgn} className="mt-3 space-y-2">
                  <textarea
                    aria-label="PGN text"
                    value={pgn}
                    onChange={(e) => setPgn(e.target.value)}
                    rows={6}
                    placeholder="1. e4 e5 2. Nf3 Nc6 …"
                    className="w-full rounded-lg border border-line bg-bg p-3 font-mono text-xs"
                  />
                  {pgnError && (
                    <p role="alert" className="text-sm text-blunder">
                      {pgnError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={!pgn.trim()}
                    className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                  >
                    Open game
                  </button>
                </form>
              </details>
            </>
          )}
          {(view === "report" || view === "practice") && !results?.games.length && (
            <>
              <h2 className="text-2xl font-bold tracking-tight">
                {view === "report" ? "Your report" : "Practice your mistakes"}
              </h2>
              <p className="text-muted">
                {me
                  ? results
                    ? `${results.username} has no standard chess games yet.`
                    : "This uses your own games."
                  : view === "report"
                    ? "Enter your Chess.com username to see what costs you the most points."
                    : "Enter your Chess.com username first. Puzzles are made from your own mistakes."}
              </p>
              {!me && connectBar}
              {status}
            </>
          )}
          {/* Stays mounted on other screens, so a running report carries on. */}
          {results && results.games.length > 0 && (
            <div hidden={view !== "report" && view !== "practice"}>
              <ReportPanel
                key={results.username}
                games={results.games}
                practicing={practicing}
                onPractice={(on) => show(on ? "practice" : "report")}
                onOpenGame={open}
              />
            </div>
          )}
          <footer className="mt-8 text-xs text-muted">
            Analysis by{" "}
            <a className="underline" href="https://github.com/nmrugg/stockfish.js">
              Stockfish.js
            </a>{" "}
            (
            <a className="underline" href={assetUrl("/engine/Copying.txt")}>
              GPL-3.0
            </a>
            ), running on your device. Not affiliated with Chess.com or Lichess.
          </footer>
        </div>
      </main>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { rememberAccount } from "@/lib/accounts";
import { fetchArchives, fetchMonth, type GameSummary } from "@/lib/chesscom";
import { assetUrl } from "@/lib/assets";
import { gameFromPgn } from "@/lib/game";
import { GameList } from "./GameList";
import { GameViewer } from "./GameViewer";
import { Nav, type View } from "./Nav";
import { ReportPanel } from "./ReportPanel";
import { SearchBar } from "./SearchBar";
import { EXAMPLE_PGN, Welcome } from "./Welcome";
import type { Moment } from "@/lib/report";

interface Selection {
  game: GameSummary;
  /** Set when opened from the report, to start at that mistake. */
  moment?: Moment;
  /** Where "Back" leads. */
  from: View;
}

interface Results {
  username: string;
  games: GameSummary[];
  /** Monthly archives not loaded yet, newest first. */
  older: string[];
}

export function Analyzer() {
  const [view, setView] = useState<View>("home");
  /** Which of the two the report panel shows, kept while another screen is open. */
  const [practicing, setPracticing] = useState(false);
  const [results, setResults] = useState<Results | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  /** The account searched last. */
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pgn, setPgn] = useState("");
  const [pgnError, setPgnError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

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

  /** Loads months until one has games, adding them to `base`. */
  async function load(name: string, base: Results | null) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    try {
      const older = base ? [...base.older] : await fetchArchives(name, controller.signal);
      let added: GameSummary[] = [];
      while (added.length === 0 && older.length > 0) {
        added = await fetchMonth(older[0], name, controller.signal);
        older.shift();
      }
      if (controller.signal.aborted) return;
      if (!base) {
        // Chess.com's own spelling of the name, when there's a game to take it from.
        const game = added[0];
        rememberAccount((game?.playerColor && game[game.playerColor].name) || name);
      }
      setResults({ username: name, games: [...(base?.games ?? []), ...added], older });
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      if (request.current === controller) setLoading(false);
    }
  }

  function search(name: string) {
    setName(name);
    setResults(null);
    setSelected(null);
    if (view === "home") show("games");
    void load(name, null);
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
  const searchBar = <SearchBar current={name} onSearch={search} />;
  const status = (
    <>
      {error && (
        <p role="alert" className="tile text-sm text-blunder">
          {error}
        </p>
      )}
      {loading && !results && (
        <p role="status" className="tile text-sm text-muted">
          Loading games…
        </p>
      )}
    </>
  );

  return (
    <div className="lg:flex">
      <h1 className="sr-only">Chess Analyzer</h1>
      <Nav view={view} onChange={navigate} />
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
          {view === "home" && (
            <Welcome search={searchBar} onExample={() => open(gameFromPgn(EXAMPLE_PGN))} />
          )}
          {view === "games" && (
            <>
              <h2 className="text-2xl font-bold tracking-tight">Games</h2>
              {searchBar}
              {status}
              {results && (
                <GameList
                  games={results.games}
                  username={results.username}
                  onSelect={(game) => open(game)}
                  onLoadOlder={
                    results.older.length > 0
                      ? () => void load(results.username, results)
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
                {view === "report"
                  ? "Enter your Chess.com username to see what costs you the most points."
                  : "Enter your Chess.com username first. Puzzles are made from your own mistakes."}
              </p>
              {searchBar}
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

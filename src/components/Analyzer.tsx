"use client";

import { useRef, useState } from "react";
import { fetchArchives, fetchMonth, type GameSummary } from "@/lib/chesscom";
import { assetUrl } from "@/lib/assets";
import { gameFromPgn } from "@/lib/game";
import { GameList } from "./GameList";
import { GameViewer } from "./GameViewer";
import { Logo } from "./Logo";
import { ReportPanel } from "./ReportPanel";
import { ThemeToggle } from "./ThemeToggle";
import { EXAMPLE_PGN, Welcome } from "./Welcome";
import type { Moment } from "@/lib/report";

interface Selection {
  game: GameSummary;
  /** Set when opened from the report, to start at that mistake. */
  moment?: Moment;
}

interface Results {
  username: string;
  games: GameSummary[];
  /** Monthly archives not loaded yet, newest first. */
  older: string[];
}

export function Analyzer() {
  const [username, setUsername] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pgn, setPgn] = useState("");
  const [pgnError, setPgnError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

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
      setResults({ username: name, games: [...(base?.games ?? []), ...added], older });
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      if (request.current === controller) setLoading(false);
    }
  }

  function search(e: React.FormEvent) {
    e.preventDefault();
    const name = username.trim();
    if (!name) return;
    setResults(null);
    setSelected(null);
    void load(name, null);
  }

  function openPgn(e: React.FormEvent) {
    e.preventDefault();
    try {
      setSelected({ game: gameFromPgn(pgn) });
      setPgnError(null);
    } catch {
      setPgnError("That PGN couldn't be read. Paste the full text of one game.");
    }
  }

  return (
    <>
      <header className="bg-bar text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4 sm:px-6">
          <h1 className="mr-auto flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Logo className="size-8" />
            Chess Analyzer
          </h1>
          <form onSubmit={search} className="order-last flex w-full gap-2 md:order-none md:w-auto">
            <input
              aria-label="Chess.com username"
              placeholder="Chess.com username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-md bg-white px-3 py-2 text-[#16211a] placeholder:text-[#566459] focus-visible:outline-white md:w-64"
            />
            <button
              type="submit"
              className="rounded-md bg-[#f0c14b] px-4 py-2 font-medium text-[#2b2205] hover:bg-[#f6cf6b] focus-visible:outline-white"
            >
              Get games
            </button>
          </form>
          <ThemeToggle />
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <aside className={`space-y-4 ${selected ? "order-last lg:order-none" : ""}`}>
            {error && (
              <p role="alert" className="text-sm text-blunder">
                {error}
              </p>
            )}
            {loading && !results && (
              <p role="status" className="text-sm text-muted">
                Loading games…
              </p>
            )}
            {results && (
              <GameList
                games={results.games}
                username={results.username}
                selectedId={selected?.game.id}
                onSelect={(game) => setSelected({ game })}
                onLoadOlder={
                  results.older.length > 0 ? () => void load(results.username, results) : undefined
                }
                loading={loading}
              />
            )}
            <details className="card p-3">
              <summary className="cursor-pointer text-sm font-medium">Paste a game (PGN)</summary>
              <form onSubmit={openPgn} className="mt-3 space-y-2">
                <textarea
                  aria-label="PGN text"
                  value={pgn}
                  onChange={(e) => setPgn(e.target.value)}
                  rows={6}
                  placeholder="1. e4 e5 2. Nf3 Nc6 …"
                  className="w-full rounded-md border border-line bg-bg p-2 font-mono text-xs"
                />
                {pgnError && (
                  <p role="alert" className="text-sm text-blunder">
                    {pgnError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={!pgn.trim()}
                  className="rounded-md border border-line px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Open game
                </button>
              </form>
            </details>
          </aside>

          <main>
            {selected && (
              <>
                <button
                  onClick={() => setSelected(null)}
                  className="mb-4 rounded-md border border-line bg-panel px-3 py-1.5 text-sm font-medium"
                >
                  ← Back
                </button>
                <GameViewer
                  key={`${selected.game.id}:${selected.moment?.at ?? ""}`}
                  game={selected.game}
                  moment={selected.moment}
                />
              </>
            )}
            {/* Stays mounted while a game is open, so a running report carries on. */}
            {results && results.games.length > 0 && (
              <div hidden={selected !== null}>
                <ReportPanel
                  games={results.games}
                  onOpenMoment={(game, moment) => setSelected({ game, moment })}
                />
              </div>
            )}
            {!selected && !results && (
              <Welcome onExample={() => setSelected({ game: gameFromPgn(EXAMPLE_PGN) })} />
            )}
          </main>
        </div>

        <footer className="mt-10 text-xs text-muted">
          Analysis by{" "}
          <a className="underline" href="https://github.com/nmrugg/stockfish.js">
            Stockfish.js
          </a>{" "}
          (
          <a className="underline" href={assetUrl("/engine/Copying.txt")}>
            GPL-3.0
          </a>
          ), running on your device. Move sounds by Enigmahack, from{" "}
          <a className="underline" href="https://github.com/lichess-org/lila">
            Lichess
          </a>{" "}
          (
          <a className="underline" href={assetUrl("/sounds/LICENSE.txt")}>
            AGPL-3.0
          </a>
          ). Not affiliated with Chess.com or Lichess.
        </footer>
      </div>
    </>
  );
}

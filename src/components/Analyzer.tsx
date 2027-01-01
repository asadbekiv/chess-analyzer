"use client";

import { useEffect, useRef, useState } from "react";
import { rememberAccount } from "@/lib/accounts";
import { fetchArchives, fetchMonth, type GameSummary } from "@/lib/chesscom";
import { assetUrl } from "@/lib/assets";
import { gameFromPgn } from "@/lib/game";
import { GameList } from "./GameList";
import { GameViewer } from "./GameViewer";
import { Logo } from "./Logo";
import { ReportPanel } from "./ReportPanel";
import { SearchBar } from "./SearchBar";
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
  const [results, setResults] = useState<Results | null>(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pgn, setPgn] = useState("");
  const [pgnError, setPgnError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const main = useRef<HTMLElement>(null);

  // A game picked far down a list would otherwise open out of sight above.
  useEffect(() => {
    if (selected && main.current && main.current.getBoundingClientRect().top < 0) {
      main.current.scrollIntoView();
    }
  }, [selected]);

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
      <header>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-3 pt-4 sm:px-6">
          <h1 className="mr-auto flex items-center gap-2 text-xl font-extrabold tracking-tight">
            <Logo className="size-9 text-good" />
            Chess Analyzer
          </h1>
          <SearchBar onSearch={search} />
          <ThemeToggle />
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6">
        {error && (
          <p role="alert" className="tile mb-3 text-sm text-blunder">
            {error}
          </p>
        )}
        {loading && !results && (
          <p role="status" className="tile mb-3 text-sm text-muted">
            Loading games…
          </p>
        )}
        <div
          className={`grid grid-cols-1 items-start gap-3 ${results && !selected ? "lg:grid-cols-[20rem_minmax(0,1fr)]" : ""}`}
        >
          {/* An open game gets the whole width; "Back" returns to the list. */}
          <aside hidden={selected !== null} className={`space-y-3 ${results ? "" : "order-last"}`}>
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
            <details className="tile">
              <summary className="cursor-pointer text-sm font-bold">Paste a game (PGN)</summary>
              <form onSubmit={openPgn} className="mt-3 space-y-2">
                <textarea
                  aria-label="PGN text"
                  value={pgn}
                  onChange={(e) => setPgn(e.target.value)}
                  rows={6}
                  placeholder="1. e4 e5 2. Nf3 Nc6 …"
                  className="w-full rounded-2xl border border-line bg-bg p-3 font-mono text-xs"
                />
                {pgnError && (
                  <p role="alert" className="text-sm text-blunder">
                    {pgnError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={!pgn.trim()}
                  className="rounded-full border border-line px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                >
                  Open game
                </button>
              </form>
            </details>
          </aside>

          <main ref={main} className="scroll-mt-4">
            {selected && (
              <>
                <button
                  onClick={() => setSelected(null)}
                  className="mb-3 rounded-full bg-panel px-4 py-2 text-sm font-semibold"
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
                  onOpenGame={(game, moment) => setSelected({ game, moment })}
                />
              </div>
            )}
            {!selected && !results && (
              <Welcome onExample={() => setSelected({ game: gameFromPgn(EXAMPLE_PGN) })} />
            )}
          </main>
        </div>

        <footer className="mt-8 px-1 text-xs text-muted">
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
    </>
  );
}

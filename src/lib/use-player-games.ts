import { useCallback, useEffect, useRef, useState } from "react";
import { fetchArchives, fetchMonth, type GameSummary } from "./chesscom";

export interface PlayerGames {
  /** As Chess.com spells it, when there's a game to take it from. */
  username: string;
  games: GameSummary[];
  /** Monthly archives not loaded yet, newest first. */
  older: string[];
}

/**
 * The first load goes on past a month with few games, as at the start of a
 * month, but not for long.
 */
const ENOUGH_GAMES = 20;
const MAX_FIRST_MONTHS = 3;

/** The name as Chess.com spells it, taken from one of the player's games. */
function spelling(name: string, game?: GameSummary): string {
  const found = game?.playerColor && game[game.playerColor].name;
  // Anything but a difference in capitals would be someone else.
  return found?.toLowerCase() === name.toLowerCase() ? found : name;
}

/** One player's games, loaded from Chess.com a month at a time. */
export function usePlayerGames() {
  const [results, setResults] = useState<PlayerGames | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  /** Replaces what is shown, dropping any request still running. */
  const set = useCallback((next: PlayerGames | null) => {
    request.current?.abort();
    request.current = null;
    setResults(next);
    setLoading(false);
    setError(null);
  }, []);

  /**
   * Loads a player's newest games or, given `base`, adds the next older month
   * that has any. Resolves to the games shown, or undefined if they couldn't be
   * loaded or aren't wanted anymore.
   */
  const load = useCallback(
    async (name: string, base?: PlayerGames): Promise<PlayerGames | undefined> => {
      set(base ?? null);
      const controller = new AbortController();
      const { signal } = controller;
      request.current = controller;
      setLoading(true);
      let shown: PlayerGames | undefined;
      try {
        const older = base ? [...base.older] : await fetchArchives(name, signal);
        const games = [...(base?.games ?? [])];
        const enough = base ? games.length + 1 : ENOUGH_GAMES;
        let months = 0;
        do {
          const added = older.length ? await fetchMonth(older[0], name, signal) : [];
          if (signal.aborted) return undefined;
          older.shift();
          games.push(...added);
          if (added.length) months++;
          if (games.length || !older.length) {
            shown = { username: spelling(name, games[0]), games: [...games], older: [...older] };
            setResults(shown);
          }
        } while (older.length && games.length < enough && months < MAX_FIRST_MONTHS);
        return shown;
      } catch (err) {
        if (signal.aborted) return undefined;
        // Some of the games are better than none; "Load older games" tries again.
        if (shown) return shown;
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        if (request.current === controller) setLoading(false);
      }
    },
    [set],
  );

  return { results, loading, error, load, set };
}

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchArchives, fetchMonth, type GameSummary } from "./chesscom";

export interface PlayerGames {
  /** As Chess.com spells it, when there's a game to take it from. */
  username: string;
  games: GameSummary[];
  /** Monthly archives not loaded yet, newest first. */
  older: string[];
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
   * Loads months until one has games, adding them to `base`. Resolves to the
   * games shown, or undefined if they couldn't be loaded or aren't wanted anymore.
   */
  const load = useCallback(
    async (name: string, base?: PlayerGames): Promise<PlayerGames | undefined> => {
      set(base ?? null);
      const controller = new AbortController();
      request.current = controller;
      setLoading(true);
      try {
        const older = base ? [...base.older] : await fetchArchives(name, controller.signal);
        let added: GameSummary[] = [];
        while (added.length === 0 && older.length > 0) {
          added = await fetchMonth(older[0], name, controller.signal);
          older.shift();
        }
        if (controller.signal.aborted) return undefined;
        const game = added[0];
        const found = game?.playerColor && game[game.playerColor].name;
        // Anything but a difference in capitals would be someone else.
        const spelled = found?.toLowerCase() === name.toLowerCase() ? found : name;
        const next = { username: spelled, games: [...(base?.games ?? []), ...added], older };
        setResults(next);
        return next;
      } catch (err) {
        if (controller.signal.aborted) return undefined;
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        if (request.current === controller) setLoading(false);
      }
    },
    [set],
  );

  return { results, loading, error, load, set };
}

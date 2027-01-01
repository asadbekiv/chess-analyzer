// Client for Chess.com's free, read-only public API (no key needed).
const API = "https://api.chess.com/pub";

export type Color = "white" | "black";
export type Outcome = "win" | "loss" | "draw";

interface ApiPlayer {
  username: string;
  rating: number;
  result: string;
}

interface ApiGame {
  url: string;
  pgn?: string;
  end_time: number;
  time_class: string;
  rules: string;
  white: ApiPlayer;
  black: ApiPlayer;
}

export interface GameSummary {
  id: string;
  pgn: string;
  white: { name: string; rating?: number };
  black: { name: string; rating?: number };
  /** Which side the searched player had; absent for pasted games. */
  playerColor?: Color;
  outcome?: Outcome;
  timeClass?: string;
  endedAt?: Date;
  url?: string;
}

const DRAWS = new Set([
  "agreed",
  "repetition",
  "stalemate",
  "insufficient",
  "50move",
  "timevsinsufficient",
]);

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new Error("Couldn't reach Chess.com. Check your connection and try again.");
  }
  if (res.status === 404) throw new Error("No Chess.com player has that username.");
  if (res.status === 429) throw new Error("Chess.com is rate-limiting requests. Wait a minute and try again.");
  if (!res.ok) throw new Error(`Chess.com returned an error (${res.status}). Try again later.`);
  return res.json() as Promise<T>;
}

/** Monthly archive URLs, newest first. */
export async function fetchArchives(username: string, signal: AbortSignal): Promise<string[]> {
  const name = encodeURIComponent(username.trim().toLowerCase());
  const data = await getJson<{ archives: string[] }>(`${API}/player/${name}/games/archives`, signal);
  return data.archives.toReversed();
}

/** Standard-chess games in one monthly archive, newest first. */
export async function fetchMonth(
  archiveUrl: string,
  username: string,
  signal: AbortSignal,
): Promise<GameSummary[]> {
  const { games } = await getJson<{ games: ApiGame[] }>(archiveUrl, signal);
  return games
    .filter((g) => g.rules === "chess" && g.pgn)
    .map((g) => toSummary(g, username))
    .toReversed();
}

function toSummary(g: ApiGame, username: string): GameSummary {
  const playerColor: Color =
    g.white.username.toLowerCase() === username.trim().toLowerCase() ? "white" : "black";
  const result = g[playerColor].result;
  return {
    id: g.url,
    pgn: g.pgn!,
    white: { name: g.white.username, rating: g.white.rating },
    black: { name: g.black.username, rating: g.black.rating },
    playerColor,
    outcome: result === "win" ? "win" : DRAWS.has(result) ? "draw" : "loss",
    timeClass: g.time_class,
    endedAt: new Date(g.end_time * 1000),
    url: g.url,
  };
}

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
  /** "180+2" or "600" in seconds; "1/86400" for daily games. */
  time_control: string;
  rules: string;
  rated?: boolean;
  white: ApiPlayer;
  black: ApiPlayer;
}

export interface GamePlayer {
  name: string;
  rating?: number;
  /** Their Chess.com username, when they have one. */
  account?: string;
}

export interface GameSummary {
  id: string;
  pgn: string;
  /** What the game was part of, for the example game. */
  event?: string;
  white: GamePlayer;
  black: GamePlayer;
  /** What the result meant, for the example game. */
  meaning?: string;
  /** Which side the searched player had; absent for pasted games. */
  playerColor?: Color;
  outcome?: Outcome;
  /** Chess.com's code for how the searched player's game ended, e.g. "timeout". */
  result?: string;
  /** The same code for the side that didn't win, so a won game says how too. */
  ending?: string;
  /** Whether it counted for the players' ratings. */
  rated?: boolean;
  timeClass?: string;
  /** Starting clock in seconds; absent for daily games. */
  baseTime?: number;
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
  if (res.status === 429)
    throw new Error("Chess.com is rate-limiting requests. Wait a minute and try again.");
  if (!res.ok) throw new Error(`Chess.com returned an error (${res.status}). Try again later.`);
  return res.json() as Promise<T>;
}

const avatars = new Map<string, Promise<string | undefined>>();
/** Chess.com turns away clients that ask for too much at once. */
const MAX_AVATAR_REQUESTS = 2;
let avatarRequests = 0;
const avatarQueue: (() => void)[] = [];

/** Runs the request once there's a free place, in the order asked. */
async function inAvatarQueue<T>(run: () => Promise<T>): Promise<T> {
  if (avatarRequests >= MAX_AVATAR_REQUESTS) {
    await new Promise<void>((resolve) => avatarQueue.push(resolve));
  } else avatarRequests++;
  try {
    return await run();
  } finally {
    // Hands the place to the next in line, if any.
    const next = avatarQueue.shift();
    if (next) next();
    else avatarRequests--;
  }
}

/** The address of a player's picture, or undefined if they have none or it can't be found. */
export function fetchAvatar(username: string): Promise<string | undefined> {
  const name = username.toLowerCase();
  let avatar = avatars.get(name);
  if (!avatar) {
    avatar = inAvatarQueue(() =>
      getJson<{ avatar?: string }>(
        `${API}/player/${encodeURIComponent(name)}`,
        AbortSignal.timeout(10_000),
      ),
    )
      .then((p) => (p.avatar?.startsWith("https://") ? p.avatar : undefined))
      .catch(() => {
        // Only a picture: show the initial now, and try again next time.
        avatars.delete(name);
        return undefined;
      });
    avatars.set(name, avatar);
  }
  return avatar;
}

export const RATED_SPEEDS = ["rapid", "blitz", "bullet"] as const;

export interface SpeedRating {
  now: number;
  /** The highest it has been. */
  best?: number;
  /** All rated games at this speed. */
  record?: { win: number; loss: number; draw: number };
}

/** A player's ratings; a speed they have no rating at is left out. */
export type Ratings = Partial<Record<(typeof RATED_SPEEDS)[number], SpeedRating>>;

interface ApiStats {
  last?: { rating: number };
  best?: { rating: number };
  record?: { win: number; loss: number; draw: number };
}

const ratings = new Map<string, Promise<Ratings>>();

/** A player's current ratings, asked for once per visit. */
export function fetchRatings(username: string): Promise<Ratings> {
  const name = username.toLowerCase();
  let found = ratings.get(name);
  if (!found) {
    found = getJson<Record<string, ApiStats | undefined>>(
      `${API}/player/${encodeURIComponent(name)}/stats`,
      AbortSignal.timeout(10_000),
    ).then((stats) => {
      const result: Ratings = {};
      for (const speed of RATED_SPEEDS) {
        const { last, best, record } = stats[`chess_${speed}`] ?? {};
        if (last) result[speed] = { now: last.rating, best: best?.rating, record };
      }
      return result;
    });
    // Asks again next time if it didn't work.
    found.catch(() => ratings.delete(name));
    ratings.set(name, found);
  }
  return found;
}

/** Monthly archive URLs, newest first. */
export async function fetchArchives(username: string, signal: AbortSignal): Promise<string[]> {
  const name = encodeURIComponent(username.trim().toLowerCase());
  const data = await getJson<{ archives: string[] }>(
    `${API}/player/${name}/games/archives`,
    signal,
  );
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
  const opponent = g[playerColor === "white" ? "black" : "white"];
  return {
    id: g.url,
    pgn: g.pgn!,
    white: { name: g.white.username, rating: g.white.rating, account: g.white.username },
    black: { name: g.black.username, rating: g.black.rating, account: g.black.username },
    playerColor,
    outcome: result === "win" ? "win" : DRAWS.has(result) ? "draw" : "loss",
    result,
    ending: result === "win" ? opponent.result : result,
    rated: g.rated ?? true,
    timeClass: g.time_class,
    baseTime: /^\d+(\+\d+)?$/.test(g.time_control) ? parseInt(g.time_control, 10) : undefined,
    endedAt: new Date(g.end_time * 1000),
    url: g.url,
  };
}

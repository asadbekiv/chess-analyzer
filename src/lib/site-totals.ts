import { useEffect, useSyncExternalStore } from "react";

/**
 * How much all visitors have analyzed together, kept in a Firebase Realtime
 * Database. Only these three numbers are sent, never names or games. The
 * address is public: firebase/database.rules.json limits what it can be used for.
 */
const DATABASE = process.env.NEXT_PUBLIC_TOTALS_URL ?? "";
const TOTALS = `${DATABASE}/totals.json`;

export interface Totals {
  games: number;
  moves: number;
  /** Mistakes and blunders. */
  errors: number;
}

/** Undefined while loading, null if there's nothing to show. */
let totals: Totals | null | undefined = DATABASE ? undefined : null;
const listeners = new Set<() => void>();

function publish(next: unknown) {
  const t = next as Totals | null;
  const valid = t && [t.games, t.moves, t.errors].every(Number.isFinite);
  // Keeps what's shown if a later request fails.
  if (!valid && totals) return;
  totals = valid ? t : null;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reads the totals again each time a page showing them opens. */
export function useSiteTotals(): Totals | null | undefined {
  useEffect(() => {
    if (!DATABASE) return;
    fetch(TOTALS, { signal: AbortSignal.timeout(10_000) })
      .then((res) => (res.ok ? res.json() : null))
      .then(publish, () => publish(null));
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => totals,
    () => (DATABASE ? undefined : null),
  );
}

/** The games this browser has counted already, so that none counts twice. */
const COUNTED_KEY = "chess-analyzer:v1:counted";
const MAX_COUNTED = 3000;

/** False if it was counted before, or there's no telling. */
function markCounted(id: string): boolean {
  try {
    const counted = JSON.parse(localStorage.getItem(COUNTED_KEY) ?? "[]") as string[];
    if (counted.includes(id)) return false;
    localStorage.setItem(COUNTED_KEY, JSON.stringify([...counted, id].slice(-MAX_COUNTED)));
    return true;
  } catch {
    return false;
  }
}

/** Games are sent together, as a report goes through them quickly. */
const SEND_AFTER_MS = 3000;
/** The most that the database accepts at once. */
const MAX_GAMES = 20;
const queue: Totals[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

/** Counts a game once its analysis is complete. */
export function countGame(id: string, moves: number, errors: number) {
  // Automated browsers, such as those testing the site, don't count.
  if (!DATABASE || navigator.webdriver || moves < 1) return;
  // Only the end of the address, which is enough to tell games apart.
  if (!markCounted(id.split("/").at(-1)!)) return;
  if (queue.length === 0) window.addEventListener("pagehide", send, { once: true });
  queue.push({ games: 1, moves, errors });
  clearTimeout(timer);
  timer = setTimeout(send, SEND_AFTER_MS);
}

function send() {
  clearTimeout(timer);
  const batch = queue.splice(0, MAX_GAMES);
  if (batch.length === 0) return;
  const sum = (key: keyof Totals) => batch.reduce((total, game) => total + game[key], 0);
  const add = (key: keyof Totals) => ({ ".sv": { increment: sum(key) } });
  // A plain POST, unlike a PATCH, goes out without the browser asking the
  // database first, which it has no time for while the page is being closed.
  fetch(`${TOTALS}?x-http-method-override=PATCH`, {
    method: "POST",
    // Lets it finish when the page is being closed.
    keepalive: true,
    body: JSON.stringify({ games: add("games"), moves: add("moves"), errors: add("errors") }),
  })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((next) => {
      publish(next);
      send();
    })
    // Tried again along with the next game.
    .catch(() => queue.unshift(...batch));
}

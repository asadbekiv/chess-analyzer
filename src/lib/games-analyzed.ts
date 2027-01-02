import { useEffect, useSyncExternalStore } from "react";

/**
 * How many games all visitors have analyzed together, kept in a Firebase
 * Realtime Database. Only this number is sent, never names or games. The
 * address is public: firebase/database.rules.json limits what it can be used for.
 */
const DATABASE = process.env.NEXT_PUBLIC_DATABASE_URL ?? "";
const TOTAL = `${DATABASE}/games.json`;

/** Undefined while loading, null if there's nothing to show. */
let total: number | null | undefined = DATABASE ? undefined : null;
const listeners = new Set<() => void>();

function publish(next: unknown) {
  const valid = typeof next === "number";
  // Keeps what's shown if a later request fails.
  if (!valid && total) return;
  total = valid ? next : null;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For when live updates aren't to be had, as Firebase's free plan limits how many get them. */
function readOnce() {
  fetch(TOTAL, { signal: AbortSignal.timeout(10_000) })
    .then((res) => (res.ok ? res.json() : null))
    .then(publish, () => publish(null));
}

/** Follows the total as it changes, until the returned function is called. */
function follow(): () => void {
  let source: EventSource | undefined;
  const update = () => {
    source?.close();
    source = undefined;
    // Nobody is looking at a page in the background.
    if (document.hidden) return;
    const opened = new EventSource(TOTAL);
    opened.addEventListener("put", (e) => publish((JSON.parse(e.data) as { data: unknown }).data));
    opened.onerror = () => {
      if (opened.readyState === EventSource.CLOSED) readOnce();
      // The browser keeps trying by itself; until it works there's nothing to show.
      else publish(null);
    };
    source = opened;
  };
  update();
  document.addEventListener("visibilitychange", update);
  return () => {
    source?.close();
    document.removeEventListener("visibilitychange", update);
  };
}

/** The total, kept up to date while a page shows it. */
export function useGamesAnalyzed(): number | null | undefined {
  useEffect(() => (DATABASE ? follow() : undefined), []);
  return useSyncExternalStore(
    subscribe,
    () => total,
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
const SEND_AFTER_MS = 1500;
/** The most that the database accepts at once. */
const MAX_GAMES = 20;
let waiting = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Counts a game once its analysis is complete. */
export function countGame(id: string) {
  // Automated browsers, such as those testing the site, don't count.
  if (!DATABASE || navigator.webdriver) return;
  // Only the end of the address, which is enough to tell games apart.
  if (!markCounted(id.split("/").at(-1)!)) return;
  if (waiting === 0) window.addEventListener("pagehide", send, { once: true });
  waiting++;
  timer ??= setTimeout(send, SEND_AFTER_MS);
}

function send() {
  clearTimeout(timer);
  timer = undefined;
  const count = Math.min(waiting, MAX_GAMES);
  if (count === 0) return;
  waiting -= count;
  // A plain POST, unlike a PUT, goes out without the browser asking the
  // database first, which it has no time for while the page is being closed.
  fetch(`${TOTAL}?x-http-method-override=PUT`, {
    method: "POST",
    keepalive: true,
    body: JSON.stringify({ ".sv": { increment: count } }),
  })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((next) => {
      publish(next);
      send();
    })
    // Tried again along with the next game.
    .catch(() => (waiting += count));
}

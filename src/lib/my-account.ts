import { useSyncExternalStore } from "react";

/** The visitor's own Chess.com username. It never leaves this browser, except to load games. */
const KEY = "chess-analyzer:v1:me";

const listeners = new Set<() => void>();
/** Undefined until it's first read. */
let account: string | null | undefined;

export function readMyAccount(): string | null {
  if (account === undefined) {
    try {
      account = localStorage.getItem(KEY);
    } catch {
      account = null;
    }
  }
  return account;
}

/** Stays until it's set to null. */
export function saveMyAccount(name: string | null) {
  account = name;
  try {
    if (name) localStorage.setItem(KEY, name);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked; it lasts until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useMyAccount(): string | null {
  return useSyncExternalStore(subscribe, readMyAccount, () => null);
}

import { useSyncExternalStore } from "react";

const KEY = "chess-analyzer:v1:board-size";
export const MIN_BOARD_SIZE = 320;

const listeners = new Set<() => void>();
/** In pixels; null follows the window. Undefined until it's first read. */
let size: number | null | undefined;

function read(): number | null {
  if (size === undefined) {
    try {
      const saved = Number(localStorage.getItem(KEY));
      size = saved >= MIN_BOARD_SIZE ? saved : null;
    } catch {
      size = null;
    }
  }
  return size;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function setSize(next: number | null) {
  size = next;
  try {
    if (next === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(next));
  } catch {
    // Storage is blocked; the size lasts until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

/** The board width the visitor chose, shared by every board that can be resized. */
export function useBoardSize(): [number | null, (size: number | null) => void] {
  return [useSyncExternalStore(subscribe, read, () => null), setSize];
}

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
  listeners.forEach((listener) => listener());
}

/** Remembers the current size. Separate, so that dragging doesn't write at every step. */
function saveSize() {
  try {
    if (size) localStorage.setItem(KEY, String(size));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked; the size lasts until the page is closed.
  }
}

/** The width of the board's column the visitor chose, shared by games and practice. */
export function useBoardSize(): [number | null, typeof setSize, typeof saveSize] {
  return [useSyncExternalStore(subscribe, read, () => null), setSize, saveSize];
}

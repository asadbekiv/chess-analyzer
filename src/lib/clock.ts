/** Time left, as on a chess clock: "9:58", "1:02:10", or "0:07.5" when it's nearly gone. */
export function formatClock(seconds: number): string {
  // Cut, not rounded, so a clock never shows more time than there was.
  const tenths = Math.floor(seconds * 10 + 1e-6);
  const whole = Math.floor(tenths / 10);
  const h = Math.floor(whole / 3600);
  const m = Math.floor(whole / 60) % 60;
  const s = String(whole % 60).padStart(2, "0");
  if (h) return `${h}:${String(m).padStart(2, "0")}:${s}`;
  return whole < 10 ? `${m}:${s}.${tenths % 10}` : `${m}:${s}`;
}

/** Time spent: "3.2s", "14s" or "1m 24s". */
export function formatSpent(seconds: number): string {
  if (seconds < 9.95) return `${seconds.toFixed(1)}s`;
  const whole = Math.round(seconds);
  if (whole < 60) return `${whole}s`;
  const m = Math.floor(whole / 60);
  return m < 60 ? `${m}m ${whole % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

export interface TimeControl {
  /** Seconds on the clock at the start. */
  base: number;
  /** Seconds added after each move. */
  increment: number;
}

/** Reads "600" or "180+2". Daily games ("1/86400") have no running clock. */
export function parseTimeControl(text: string | undefined): TimeControl | undefined {
  const m = text?.match(/^(\d+)(?:\+(\d+))?$/);
  return m ? { base: Number(m[1]), increment: Number(m[2] ?? 0) } : undefined;
}

/** "10 min", "3 min + 2 sec" or "30 sec". */
export function describeTimeControl({ base, increment }: TimeControl): string {
  const start = base < 60 ? `${base} sec` : `${base / 60} min`;
  return increment ? `${start} + ${increment} sec` : start;
}

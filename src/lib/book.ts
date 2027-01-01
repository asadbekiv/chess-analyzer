import { assetUrl } from "./assets";
import type { Ply } from "./game";

interface BookData {
  names: string[];
  positions: Record<string, number>;
}

export interface BookLine {
  /** How many moves from the start were known opening theory. */
  length: number;
  name?: string;
}

let data: Promise<BookData> | null = null;

function loadBook(): Promise<BookData> {
  data ??= fetch(assetUrl("/openings.json")).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json() as Promise<BookData>;
  });
  // Let a failed download be retried next time.
  data.catch(() => (data = null));
  return data;
}

/** Without the book, moves are simply judged by the engine instead. */
export async function findBookLine(plies: Ply[]): Promise<BookLine> {
  const line: BookLine = { length: 0 };
  try {
    const { names, positions } = await loadBook();
    for (const ply of plies) {
      const index = positions[ply.after.split(" ").slice(0, 2).join(" ")];
      if (index === undefined) break;
      line.length++;
      if (index >= 0) line.name = names[index];
    }
  } catch {
    return { length: 0 };
  }
  return line;
}

// Regenerates public/openings.json, the positions that count as book moves.
// Source: https://github.com/lichess-org/chess-openings (CC0 public domain).
// Only needed to pick up changes there: node scripts/build-book.mjs
import { writeFileSync } from "node:fs";
import { Chess } from "chess.js";

const SOURCE = "https://raw.githubusercontent.com/lichess-org/chess-openings/master";

const lines = [];
for (const volume of "abcde") {
  const res = await fetch(`${SOURCE}/${volume}.tsv`);
  if (!res.ok) throw new Error(`${volume}.tsv: HTTP ${res.status}`);
  for (const row of (await res.text()).trim().split("\n").slice(1)) {
    const [, name, pgn] = row.split("\t");
    lines.push({ name, moves: pgn.replace(/\d+\.+\s*/g, "").split(/\s+/) });
  }
}
// Shorter lines first, so every position is named before longer lines pass through it.
lines.sort((a, b) => a.moves.length - b.moves.length);

const names = [];
/** Board and side to move -> index in `names`, or -1 when only passed through. */
const positions = {};
for (const { name, moves } of lines) {
  const chess = new Chess();
  moves.forEach((san, i) => {
    chess.move(san);
    const key = chess.fen().split(" ").slice(0, 2).join(" ");
    if (i === moves.length - 1) positions[key] = names.push(name) - 1;
    else positions[key] ??= -1;
  });
}

writeFileSync(new URL("../public/openings.json", import.meta.url), JSON.stringify({ names, positions }));
console.log(`${names.length} openings, ${Object.keys(positions).length} positions`);

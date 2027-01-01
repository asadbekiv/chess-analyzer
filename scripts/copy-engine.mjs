// Copies the browser build of Stockfish (GPL-3.0) into public/engine so it is
// served as a static file. Runs automatically before `dev` and `build`.
import { copyFileSync, mkdirSync } from "node:fs";

const from = new URL("../node_modules/stockfish/", import.meta.url);
const to = new URL("../public/engine/", import.meta.url);

mkdirSync(to, { recursive: true });
for (const ext of ["js", "wasm"]) {
  const name = `stockfish-19-lite-single.${ext}`;
  copyFileSync(new URL(`bin/${name}`, from), new URL(name, to));
}
copyFileSync(new URL("Copying.txt", from), new URL("Copying.txt", to));

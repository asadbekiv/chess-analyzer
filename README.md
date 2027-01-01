# Chess Analyzer

Replay your Chess.com games and find your mistakes with Stockfish. Free, no account, no server:
games come from Chess.com's public API and the engine runs in the visitor's browser.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## How it works

- `src/lib/chesscom.ts` loads games from the Chess.com public API, a month at a time
- `src/lib/game.ts` reads PGN into positions
- `src/lib/engine.ts` runs Stockfish in a Web Worker
- `src/lib/analysis.ts` turns engine scores into accuracy, inaccuracies, mistakes and blunders
- `src/lib/report.ts` checks many games at once and turns them into statistics and advice
- `scripts/copy-engine.mjs` copies the engine into `public/engine` before `dev` and `build`

## Deployment

Every push to `main` publishes the site to GitHub Pages (`.github/workflows/deploy.yml`). This needs
a public repository with **Settings → Pages → Source** set to **GitHub Actions**.

## Licence note

Stockfish is GPL-3.0. Publishing this app with it included generally means releasing this app's
source under a compatible licence too.

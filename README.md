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
- `src/lib/my-account.ts` remembers the visitor's own username in their browser; there is no login
- `src/lib/game.ts` reads PGN into positions
- `src/lib/engine.ts` runs Stockfish in a Web Worker
- `src/lib/use-engine.ts` checks single positions, such as the visitor's own moves in a game
- `src/lib/analysis.ts` turns engine scores into accuracy, inaccuracies, mistakes and blunders
- `src/lib/classify.ts` labels each move: brilliant, great, best, book, miss, blunder and so on
- `src/lib/explain.ts` says in a sentence why a weak move is weak
- `src/lib/rating.ts` estimates the rating a player performed at in one game
- `src/lib/report.ts` checks many games at once and turns them into statistics and advice
- `src/lib/practice.ts` turns the mistakes a report finds into puzzles
- `src/lib/sound.ts` plays the move sounds
- `scripts/copy-engine.mjs` copies the engine into `public/engine` before `dev` and `build`

## Games counter

The first page shows how many games all visitors have analyzed. That number is the
only thing stored online, in a Firebase Realtime Database:

- `.env.production` has the database's address; without one, the counter is off
- `firebase/database.rules.json` has its rules, to paste in the Firebase console.
  They only let the number grow, by at most 20 at a time

## Deployment

Every push to `main` publishes the site to GitHub Pages (`.github/workflows/deploy.yml`). This needs
a public repository with **Settings → Pages → Source** set to **GitHub Actions**.

## License

GPL-3.0; see [LICENSE](LICENSE). The site includes
[Stockfish.js](https://github.com/nmrugg/stockfish.js), which is also GPL-3.0.
Opening names come from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
Move sounds are by [Kenney](https://kenney.nl) (CC0).
The pieces in `public/pieces.png` are from [react-chessboard](https://github.com/Clariity/react-chessboard) (MIT).

import { Chess } from "chess.js";
import { assetUrl } from "./assets";

/** Always from White's point of view. `mate: 0` never occurs; see `over`. */
export type Score =
  | { type: "cp"; value: number }
  | { type: "mate"; value: number }
  | { type: "over"; winner: "w" | "b" | null };

export interface Evaluation {
  score: Score;
  /** Best move in UCI form, e.g. "e2e4". Absent once the game is over. */
  bestMove?: string;
}

const ENGINE_URL = assetUrl("/engine/stockfish-19-lite-single.js");

/** Stockfish in a Web Worker. Evaluate one position at a time. */
export class Engine {
  private worker = new Worker(ENGINE_URL);
  private onLine: ((line: string) => void) | null = null;
  private fail: ((err: Error) => void) | null = null;

  constructor() {
    this.worker.onmessage = (e) => this.onLine?.(String(e.data));
    this.worker.onerror = () => this.fail?.(new Error("The chess engine failed to load."));
  }

  async init() {
    await this.run("uci", (line) => line === "uciok");
    await this.run("isready", (line) => line === "readyok");
  }

  /** Clears what the engine remembers, so games don't influence each other. */
  async newGame() {
    this.worker.postMessage("ucinewgame");
    await this.run("isready", (line) => line === "readyok");
  }

  async evaluate(fen: string, depth: number): Promise<Evaluation> {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      return { score: { type: "over", winner: chess.turn() === "w" ? "b" : "w" } };
    }
    if (chess.isStalemate() || chess.isInsufficientMaterial()) {
      return { score: { type: "over", winner: null } };
    }

    // UCI scores are relative to the side to move.
    const sign = chess.turn() === "w" ? 1 : -1;
    let score: Score = { type: "cp", value: 0 };
    let bestMove: string | undefined;

    this.worker.postMessage(`position fen ${fen}`);
    await this.run(`go depth ${depth}`, (line) => {
      const s = line.match(/^info .*\bscore (cp|mate) (-?\d+)/);
      if (s && !/\b(lower|upper)bound\b/.test(line)) {
        score = { type: s[1] as "cp" | "mate", value: sign * Number(s[2]) };
      }
      const best = line.match(/^bestmove (\S+)/);
      if (best) bestMove = best[1];
      return best !== null;
    });
    return { score, bestMove };
  }

  /** Stops the worker; any evaluation in progress rejects. */
  dispose() {
    this.worker.terminate();
    this.fail?.(new Error("Analysis cancelled."));
  }

  private run(command: string, isDone: (line: string) => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const settle = () => {
        this.onLine = null;
        this.fail = null;
      };
      this.onLine = (line) => {
        if (isDone(line)) {
          settle();
          resolve();
        }
      };
      this.fail = (err) => {
        settle();
        reject(err);
      };
      this.worker.postMessage(command);
    });
  }
}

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
  /** Best play from here in UCI form, starting with `bestMove`. */
  line: string[];
  /** Score of the second-best move, when two lines were asked for and exist. */
  secondScore?: Score;
}

const ENGINE_URL = assetUrl("/engine/stockfish-19-lite-single.js");

/** Stockfish in a Web Worker. Evaluate one position at a time. */
export class Engine {
  private worker = new Worker(ENGINE_URL);
  private onLine: ((line: string) => void) | null = null;
  private fail: ((err: Error) => void) | null = null;
  private lines = 1;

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

  async evaluate(fen: string, depth: number, lines: 1 | 2 = 1): Promise<Evaluation> {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      return { score: { type: "over", winner: chess.turn() === "w" ? "b" : "w" }, line: [] };
    }
    if (chess.isStalemate() || chess.isInsufficientMaterial()) {
      return { score: { type: "over", winner: null }, line: [] };
    }

    // UCI scores are relative to the side to move.
    const sign = chess.turn() === "w" ? 1 : -1;
    let score: Score = { type: "cp", value: 0 };
    let moves: string[] = [];
    let secondScore: Score | undefined;
    let bestMove: string | undefined;

    if (lines !== this.lines) {
      this.worker.postMessage(`setoption name MultiPV value ${lines}`);
      this.lines = lines;
    }
    this.worker.postMessage(`position fen ${fen}`);
    await this.run(`go depth ${depth}`, (line) => {
      const s = line.match(/^info .*\bscore (cp|mate) (-?\d+)/);
      if (s && !/\b(lower|upper)bound\b/.test(line)) {
        const found: Score = { type: s[1] as "cp" | "mate", value: sign * Number(s[2]) };
        if (/\bmultipv 2\b/.test(line)) secondScore = found;
        else {
          score = found;
          moves =
            line
              .match(/ pv (.+)$/)?.[1]
              .trim()
              .split(/\s+/) ?? [];
        }
      }
      const best = line.match(/^bestmove (\S+)/);
      if (best) bestMove = best[1];
      return best !== null;
    });
    // The line can lag behind the final choice if the last search was cut short.
    return {
      score,
      bestMove,
      line: moves[0] === bestMove ? moves : bestMove ? [bestMove] : [],
      secondScore,
    };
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

/**
 * Runs jobs on several engines at once, leaving some of the device free.
 * Resolves early if the signal aborts; rejects if an engine fails.
 */
export async function runOnEngines<T>(
  jobs: T[],
  signal: AbortSignal,
  run: (engine: Engine, job: T) => Promise<void>,
): Promise<void> {
  const queue = [...jobs];
  const cores = navigator.hardwareConcurrency || 2;
  const count = Math.min(queue.length, Math.max(1, Math.min(4, Math.floor(cores / 2))));
  const engines = Array.from({ length: count }, () => new Engine());
  const disposeAll = () => engines.forEach((e) => e.dispose());
  signal.addEventListener("abort", disposeAll);
  try {
    await Promise.all(
      engines.map(async (engine) => {
        await engine.init();
        while (queue.length > 0 && !signal.aborted) await run(engine, queue.shift()!);
      }),
    );
  } catch (err) {
    if (!signal.aborted) throw err;
  } finally {
    signal.removeEventListener("abort", disposeAll);
    disposeAll();
  }
}

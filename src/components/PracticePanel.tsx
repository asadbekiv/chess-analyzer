"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chessboard } from "react-chessboard";
import { Engine } from "@/lib/engine";
import { moveNumber, parsePgn } from "@/lib/game";
import {
  isGoodEnough,
  loadSolved,
  saveSolved,
  tryMove,
  type Attempt,
  type Puzzle,
} from "@/lib/practice";
import type { ErrorKind, Moment } from "@/lib/report";
import type { GameSummary } from "@/lib/chesscom";
import { playMoveSound } from "@/lib/sound";
import { MOVE_STYLE, MoveBadge } from "./MoveBadge";
import { SoundToggle } from "./SoundToggle";

const CONSEQUENCE: Record<ErrorKind, string> = {
  material: ", which lost material",
  mate: ", which allowed a forced checkmate",
  winning: ", which gave up a winning position",
  other: "",
};

interface Props {
  puzzles: Puzzle[];
  onExit: () => void;
  onOpenMoment: (game: GameSummary, moment: Moment) => void;
}

export function PracticePanel({ puzzles, onExit, onOpenMoment }: Props) {
  const [solved, setSolved] = useState(loadSolved);
  const [queue, setQueue] = useState(() => puzzles.filter((p) => !solved.has(p.id)));
  /** Changes with every puzzle shown, so one that comes back starts fresh. */
  const [turn, setTurn] = useState(0);
  const engine = useRef<Promise<Engine> | null>(null);

  useEffect(
    () => () => {
      engine.current?.then((e) => e.dispose()).catch(() => {});
      engine.current = null;
    },
    [],
  );

  async function check(fen: string, attempt: Attempt): Promise<boolean> {
    engine.current ??= (async () => {
      const e = new Engine();
      await e.init();
      return e;
    })();
    try {
      return await isGoodEnough(await engine.current, fen, attempt);
    } catch (err) {
      engine.current = null;
      throw err;
    }
  }

  function markSolved(id: string) {
    const next = new Set(solved).add(id);
    setSolved(next);
    saveSolved(next);
  }

  /** Puzzles not solved cleanly come back at the end. */
  function next() {
    setQueue(([first, ...rest]) => (solved.has(first.id) ? rest : [...rest, first]));
    setTurn((n) => n + 1);
  }

  function restart() {
    const cleared = new Set(solved);
    puzzles.forEach((p) => cleared.delete(p.id));
    setSolved(cleared);
    saveSolved(cleared);
    setQueue(puzzles);
  }

  const solvedHere = puzzles.filter((p) => solved.has(p.id)).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onExit}
          className="rounded-md border border-line bg-panel px-3 py-1.5 text-sm font-medium"
        >
          ← Your report
        </button>
        <div className="flex items-center gap-3">
          <p className="text-sm text-muted">
            {solvedHere} of {puzzles.length} solved
          </p>
          <SoundToggle />
        </div>
      </div>
      {queue.length > 0 ? (
        <PuzzleView
          key={turn}
          puzzle={queue[0]}
          check={check}
          onSolved={() => markSolved(queue[0].id)}
          onNext={next}
          onOpenMoment={onOpenMoment}
        />
      ) : (
        <div className="rounded-lg border border-line bg-panel px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">All solved</h2>
          <p className="mt-1 text-sm text-muted">
            You found a good move in every one of these positions. Run a report on more games for new
            ones, or go through these again.
          </p>
          <button
            onClick={restart}
            className="mt-4 rounded-md bg-accent px-4 py-2 font-medium text-accent-ink"
          >
            Practice again
          </button>
        </div>
      )}
    </div>
  );
}

type Status = "waiting" | "checking" | "wrong" | "repeated" | "solved" | "revealed" | "failed";

interface PuzzleProps {
  puzzle: Puzzle;
  check: (fen: string, attempt: Attempt) => Promise<boolean>;
  /** Called only for a first try without a hint. */
  onSolved: () => void;
  onNext: () => void;
  onOpenMoment: Props["onOpenMoment"];
}

function PuzzleView({ puzzle, check, onSolved, onNext, onOpenMoment }: PuzzleProps) {
  const { game, moment } = puzzle;
  const { ply, previous } = useMemo(() => {
    const { plies } = parsePgn(game.pgn);
    return { ply: plies[moment.at - 1], previous: plies[moment.at - 2] };
  }, [game.pgn, moment.at]);

  const [status, setStatus] = useState<Status>("waiting");
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [hinted, setHinted] = useState(false);
  const [clean, setClean] = useState(true);

  const fen = ply.before;
  const done = status === "solved" || status === "revealed";
  const canMove = !done && status !== "checking";
  const from = moment.bestUci.slice(0, 2);
  const to = moment.bestUci.slice(2, 4);

  function play(source: string, target: string): boolean {
    const move = canMove ? tryMove(fen, source, target) : null;
    if (!move) return false;
    void playMoveSound(move.san);
    setPicked(null);
    setAttempt(move);
    void judge(move);
    return true;
  }

  async function judge(move: Attempt) {
    const isBest = move.uci === moment.bestUci;
    if (move.uci === ply.uci) {
      setClean(false);
      setStatus("repeated");
      return;
    }
    setStatus("checking");
    try {
      if (isBest || (await check(fen, move))) {
        setStatus("solved");
        if (clean && !hinted) onSolved();
      } else {
        setClean(false);
        setStatus("wrong");
      }
    } catch {
      setStatus("failed");
    }
  }

  function clickSquare(square: string, piece: string | undefined) {
    if (!canMove) return;
    if (piece?.startsWith(ply.color)) setPicked(square === picked ? null : square);
    else if (picked && !play(picked, square)) setPicked(null);
  }

  const styles: Record<string, React.CSSProperties> = {};
  if (previous && !done) {
    for (const s of [previous.from, previous.to]) styles[s] = { backgroundColor: "rgba(235, 190, 60, 0.5)" };
  }
  if (hinted && !done) styles[from] = { backgroundColor: `${MOVE_STYLE.best.color}cc` };
  if (picked) styles[picked] = { backgroundColor: "rgba(235, 190, 60, 0.8)" };

  const side = ply.color === "w" ? "White" : "Black";
  const opponent = game.playerColor === "white" ? game.black.name : game.white.name;
  const showAttempt = attempt && (status === "checking" || status === "solved");

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-xl">
        <Chessboard
          options={{
            id: "practice",
            position: showAttempt ? attempt.after : fen,
            boardOrientation: ply.color === "w" ? "white" : "black",
            allowDrawingArrows: false,
            allowDragging: canMove,
            animationDurationInMs: 150,
            canDragPiece: ({ piece }) => piece.pieceType.startsWith(ply.color),
            onPieceDrop: ({ sourceSquare, targetSquare }) =>
              targetSquare !== null && play(sourceSquare, targetSquare),
            onSquareClick: ({ piece, square }) => clickSquare(square, piece?.pieceType),
            squareStyles: styles,
            arrows:
              status === "revealed"
                ? [{ startSquare: from, endSquare: to, color: MOVE_STYLE.best.color }]
                : [],
            darkSquareStyle: { backgroundColor: "#6f9379" },
            lightSquareStyle: { backgroundColor: "#eaeede" },
          }}
        />
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">{side} to move</h2>
          <p className="text-sm text-muted">
            Move {moveNumber(ply)} of your game against {opponent}. You went wrong here. Find a better
            move.
          </p>
        </div>

        <div aria-live="polite" className="min-h-12 text-sm">
          {status === "checking" && <p className="text-muted">Checking your move…</p>}
          {status === "wrong" && (
            <p>
              <strong>{attempt?.san}</strong> isn&apos;t good enough. Try another move.
            </p>
          )}
          {status === "repeated" && (
            <p>
              <strong>{attempt?.san}</strong> is what you played in the game
              {CONSEQUENCE[moment.kind]}. Try another move.
            </p>
          )}
          {status === "failed" && (
            <p role="alert" className="text-blunder">
              Your move couldn&apos;t be checked. Try it again.
            </p>
          )}
          {done && (
            <div className="space-y-2">
              <p className="flex items-center gap-2">
                <MoveBadge type="best" className="size-6 text-xs" />
                <span>
                  {status === "revealed" ? (
                    <>
                      The best move was <strong>{moment.bestSan}</strong>.
                    </>
                  ) : attempt?.uci === moment.bestUci ? (
                    <>
                      <strong>{attempt.san}</strong> is the best move. Well done!
                    </>
                  ) : (
                    <>
                      <strong>{attempt?.san}</strong> works too. Stockfish&apos;s choice was{" "}
                      <strong>{moment.bestSan}</strong>.
                    </>
                  )}
                </span>
              </p>
              <p className="text-muted">
                In the game you played <strong>{moment.san}</strong>
                {CONSEQUENCE[moment.kind]}.
                {!(status === "solved" && clean && !hinted) && " This one will come back later."}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {done ? (
            <>
              <button
                onClick={onNext}
                className="rounded-md bg-accent px-4 py-2 font-medium text-accent-ink"
              >
                Next puzzle
              </button>
              <button
                onClick={() => onOpenMoment(game, moment)}
                className="rounded-md border border-line bg-panel px-4 py-2"
              >
                See it in the game
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setHinted(true)}
                disabled={hinted || status === "checking"}
                className="rounded-md border border-line bg-panel px-4 py-2 disabled:opacity-50"
              >
                Hint
              </button>
              <button
                onClick={() => setStatus("revealed")}
                disabled={status === "checking"}
                className="rounded-md border border-line bg-panel px-4 py-2 disabled:opacity-50"
              >
                Show answer
              </button>
              <button
                onClick={onNext}
                disabled={status === "checking"}
                className="rounded-md border border-line bg-panel px-4 py-2 disabled:opacity-50"
              >
                Skip
              </button>
            </>
          )}
        </div>
        {hinted && !done && (
          <p className="text-sm text-muted">Hint: the best move is with the highlighted piece.</p>
        )}
      </div>
    </div>
  );
}

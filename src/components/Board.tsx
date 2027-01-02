"use client";

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import {
  Chessboard,
  defaultArrowOptions,
  defaultPieces,
  type ChessboardOptions,
} from "react-chessboard";
import { assetUrl } from "@/lib/assets";
import type { Color } from "@/lib/chesscom";

const DARK = "#739552";
const LIGHT = "#ebecd0";
const LIGHT_SQUARE_LABEL = "#557038";
/** Smaller boards go without the letters and numbers at their edges. */
const MIN_LABELED_SIZE = 200;
/** Shows the better move. Golden orange and nearly solid, to stand out from the green squares. */
export const ARROW_COLOR = "#ffb000";
const ARROW_OPTIONS = { ...defaultArrowOptions, opacity: 0.95 };

/**
 * The squares and pieces are drawn on canvases, for the reason given in
 * Paint.tsx: in page colors, such a browser turns the board almost black.
 */
interface Props {
  options: Omit<ChessboardOptions, "squareStyles" | "boardOrientation" | "pieces">;
  orientation: Color;
  /** Colors laid over squares, by square. */
  highlights?: Record<string, string>;
}

export function Board({ options, orientation, highlights }: Props) {
  return (
    <div className="relative">
      <Squares orientation={orientation} highlights={highlights} />
      <div className="relative">
        <Chessboard
          options={{
            ...options,
            boardOrientation: orientation,
            pieces: PIECES,
            showNotation: false,
            arrowOptions: ARROW_OPTIONS,
            lightSquareStyle: { backgroundColor: "transparent" },
            darkSquareStyle: { backgroundColor: "transparent" },
          }}
        />
      </div>
    </div>
  );
}

function Squares({ orientation, highlights }: Pick<Props, "orientation" | "highlights">) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const draw = () => drawSquares(element, orientation, highlights);
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [orientation, highlights]);
  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="absolute inset-0 size-full rounded-(--board-radius)"
    />
  );
}

/** A position to look at, without moves. Fills the width it's given. */
export function StaticBoard({
  fen,
  orientation,
  highlights,
}: Pick<Props, "orientation" | "highlights"> & { fen: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ready = useSprite();
  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const draw = () => {
      drawSquares(element, orientation, highlights);
      if (ready) drawPieces(element, fen, orientation);
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fen, orientation, highlights, ready]);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="Final position"
      className="block aspect-square w-full"
    />
  );
}

function drawPieces(canvas: HTMLCanvasElement, fen: string, orientation: Color) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !sprite) return;
  ctx.imageSmoothingQuality = "high";
  const square = canvas.width / 8;
  fen
    .split(" ")[0]
    .split("/")
    .forEach((rank, y) => {
      let x = 0;
      for (const char of rank) {
        const piece = SPRITE_ORDER.indexOf(char.toUpperCase());
        if (piece < 0) {
          x += Number(char);
          continue;
        }
        const [column, row] = orientation === "white" ? [x, y] : [7 - x, 7 - y];
        ctx.drawImage(
          sprite!,
          piece * PIECE_SIZE,
          char === char.toUpperCase() ? 0 : PIECE_SIZE,
          PIECE_SIZE,
          PIECE_SIZE,
          column * square,
          row * square,
          square,
          square,
        );
        x++;
      }
    });
}

function drawSquares(
  canvas: HTMLCanvasElement,
  orientation: Color,
  highlights: Record<string, string> = {},
) {
  const ctx = canvas.getContext("2d");
  const size = canvas.clientWidth;
  if (!ctx || !size) return;
  const pixels = Math.round(size * devicePixelRatio);
  canvas.width = pixels;
  canvas.height = pixels;
  const scale = pixels / size;
  const square = pixels / 8;
  const margin = 2 * scale;
  // Small enough to stay clear of the pieces on a phone.
  const label = Math.max(8, Math.min(12, size * 0.022)) * scale;
  ctx.font = `600 ${label}px system-ui, sans-serif`;

  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 8; column++) {
      const file = "abcdefgh"[orientation === "white" ? column : 7 - column];
      const rank = orientation === "white" ? 8 - row : row + 1;
      const isLight = (row + column) % 2 === 0;
      const x = Math.round(column * square);
      const y = Math.round(row * square);
      const right = Math.round((column + 1) * square);
      const bottom = Math.round((row + 1) * square);
      for (const color of [isLight ? LIGHT : DARK, highlights[`${file}${rank}`]]) {
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, right - x, bottom - y);
      }
      if (size < MIN_LABELED_SIZE) continue;
      ctx.fillStyle = isLight ? LIGHT_SQUARE_LABEL : LIGHT;
      if (column === 0) {
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(String(rank), x + margin, y + margin);
      }
      if (row === 7) {
        ctx.textAlign = "right";
        ctx.textBaseline = "alphabetic";
        ctx.fillText(file, right - margin, bottom - margin);
      }
    }
  }
}

/** All pieces in one picture: White's in the top row, in this order. */
const SPRITE_ORDER = "KQRBNP";
const PIECE_SIZE = 160;

let sprite: HTMLImageElement | undefined;
let spriteReady = false;
const waiting = new Set<() => void>();

function loadSprite() {
  if (sprite) return;
  sprite = new Image();
  sprite.onload = () => {
    spriteReady = true;
    waiting.forEach((notify) => notify());
  };
  // Without the picture, the pieces stay as they are; the next board tries again.
  sprite.onerror = () => (sprite = undefined);
  sprite.src = assetUrl("/pieces.png");
}

function subscribe(notify: () => void) {
  waiting.add(notify);
  return () => waiting.delete(notify);
}

/** Loads the pieces' picture, and tells when it's there. */
function useSprite(): boolean {
  useEffect(loadSprite, []);
  return useSyncExternalStore(
    subscribe,
    () => spriteReady,
    () => false,
  );
}

/** One piece, such as "wQ", filling its parent. */
export function Piece({ type }: { type: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ready = useSprite();
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !sprite) return;
    const x = SPRITE_ORDER.indexOf(type[1]) * PIECE_SIZE;
    const y = type[0] === "w" ? 0 : PIECE_SIZE;
    ctx.clearRect(0, 0, PIECE_SIZE, PIECE_SIZE);
    ctx.drawImage(sprite, x, y, PIECE_SIZE, PIECE_SIZE, 0, 0, PIECE_SIZE, PIECE_SIZE);
  }, [ready, type]);

  if (!ready) return defaultPieces[type]();
  return <canvas ref={canvas} width={PIECE_SIZE} height={PIECE_SIZE} className="block size-full" />;
}

const PIECES = Object.fromEntries(
  Object.keys(defaultPieces).map((type) => [type, () => <Piece type={type} />]),
);

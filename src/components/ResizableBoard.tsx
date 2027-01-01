"use client";

import { useRef, useState } from "react";
import { MIN_BOARD_SIZE, useBoardSize } from "@/lib/board-size";

interface Props {
  className?: string;
  children: React.ReactNode;
}

/**
 * A centered column as wide as the visitor made it. Put a ResizeHandle on the
 * board inside. Phones always use the full width.
 */
export function ResizableColumn({ className = "", children }: Props) {
  const [size] = useBoardSize();
  return (
    <div
      data-board-column
      className={`mx-auto w-full [--board-size:42rem] sm:max-w-(--board-size) lg:[--board-size:max(24rem,100dvh-10rem)] ${className}`}
      style={size ? ({ "--board-size": `${size}px` } as React.CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

/** The grip on the board's corner: drag to resize, double-click for the automatic size. */
export function ResizeHandle() {
  const [, setSize] = useBoardSize();
  const [width, setWidth] = useState<number>();
  const drag = useRef<{ x: number; y: number; width: number; max: number } | null>(null);

  function measure(handle: HTMLElement) {
    const column = handle.closest<HTMLElement>("[data-board-column]")!;
    return { width: column.offsetWidth, max: column.parentElement!.clientWidth };
  }

  function resize(to: number, max: number) {
    const next = Math.round(Math.max(MIN_BOARD_SIZE, Math.min(max, to)));
    setWidth(next);
    setSize(next);
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Board size"
      aria-valuemin={MIN_BOARD_SIZE}
      aria-valuenow={width}
      title="Drag to resize the board. Double-click to reset."
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, ...measure(e.currentTarget) };
      }}
      onPointerMove={(e) => {
        const from = drag.current;
        if (!from) return;
        const x = e.clientX - from.x;
        const y = e.clientY - from.y;
        // The column is centered, so each edge moves half as far as the width changes.
        resize(from.width + 2 * (Math.abs(x) > Math.abs(y) ? x : y), from.max);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={() => {
        setWidth(undefined);
        setSize(null);
      }}
      onKeyDown={(e) => {
        const step = { ArrowRight: 24, ArrowUp: 24, ArrowLeft: -24, ArrowDown: -24 }[e.key];
        if (!step) return;
        // Otherwise the arrow keys would also step through the game.
        e.preventDefault();
        e.stopPropagation();
        const now = measure(e.currentTarget);
        resize(now.width + step, now.max);
      }}
      className="absolute -right-4 -bottom-4 z-20 hidden size-7 cursor-nwse-resize touch-none items-center justify-center rounded-md text-muted hover:bg-raised hover:text-ink sm:flex"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      >
        <path d="M20 6L6 20M20 14l-6 6" />
      </svg>
    </div>
  );
}

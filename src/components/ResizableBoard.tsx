"use client";

import { useRef, useState } from "react";
import { MIN_BOARD_SIZE, useBoardSize } from "@/lib/board-size";

interface Props {
  className?: string;
  children: React.ReactNode;
}

/**
 * On computers, a board column of the width the visitor chose, with the rest
 * beside it taking what's left. Its first child is the board's column. The top
 * left corner never moves, so the other corner can follow the pointer exactly.
 */
export function BoardLayout({ className = "", children }: Props) {
  const [size] = useBoardSize();
  return (
    <div
      data-board-layout
      className={`board-layout ${className}`}
      style={size ? ({ "--board-size": `${size}px` } as React.CSSProperties) : undefined}
    >
      {children}
    </div>
  );
}

/** The grip beside the board's corner: drag to resize, double-click for the automatic size. */
export function ResizeHandle() {
  const [, setSize, saveSize] = useBoardSize();
  const [dragging, setDragging] = useState(false);
  const from = useRef({ x: 0, y: 0, width: 0 });

  function currentWidth(handle: HTMLElement): number {
    const layout = handle.closest<HTMLElement>("[data-board-layout]")!;
    // The browser has already applied the limits set in the style sheet.
    return parseFloat(getComputedStyle(layout).gridTemplateColumns);
  }

  function stop(e: React.PointerEvent<HTMLElement>) {
    if (!dragging) return;
    setDragging(false);
    // Saves what is shown, so a drag past the limit leaves no slack to drag back.
    setSize(currentWidth(e.currentTarget));
    saveSize();
  }

  return (
    <button
      type="button"
      aria-label="Resize the board with the arrow keys"
      title="Drag to resize the board. Double-click to reset."
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY, width: currentWidth(e.currentTarget) };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        const x = e.clientX - from.current.x;
        const y = e.clientY - from.current.y;
        const by = Math.abs(x) > Math.abs(y) ? x : y;
        setSize(Math.max(MIN_BOARD_SIZE, Math.round(from.current.width + by)));
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={() => {
        setSize(null);
        saveSize();
      }}
      onKeyDown={(e) => {
        const step = { ArrowRight: 24, ArrowUp: 24, ArrowLeft: -24, ArrowDown: -24 }[e.key];
        if (!step) return;
        // Otherwise the arrow keys would also step through the game.
        e.preventDefault();
        e.stopPropagation();
        setSize(Math.max(MIN_BOARD_SIZE, currentWidth(e.currentTarget) + step));
        saveSize();
      }}
      className={`absolute -right-7.5 bottom-0 z-20 hidden size-7 touch-none items-center justify-center rounded-md hover:bg-raised hover:text-ink lg:flex ${dragging ? "bg-raised text-ink" : "text-muted"}`}
      style={{ cursor: "nwse-resize" }}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 12V6h6M18 12v6h-6M6 6l12 12" />
      </svg>
    </button>
  );
}

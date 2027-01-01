"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Fills its parent with a color that stays as it is. Some phone browsers, such
 * as Samsung Internet, repaint a page's colors in their own dark mode even when
 * the page asks them not to, but they leave pictures and canvases alone.
 */
export function Paint({ color }: { color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
  }, [color]);
  return <canvas ref={canvas} aria-hidden width={1} height={1} className="block size-full" />;
}

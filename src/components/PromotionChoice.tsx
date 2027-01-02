"use client";

import { useEffect, useRef } from "react";
import type { Color } from "@/lib/chesscom";
import type { Promotion } from "@/lib/game";
import { Piece } from "./Board";
import { Paint } from "./Paint";

/** Most wanted first, and so nearest to the pawn's square. */
const CHOICES: { piece: Promotion; name: string }[] = [
  { piece: "q", name: "Queen" },
  { piece: "n", name: "Knight" },
  { piece: "r", name: "Rook" },
  { piece: "b", name: "Bishop" },
];

interface Props {
  /** Where the pawn arrives. */
  square: string;
  orientation: Color;
  onChoose: (piece: Promotion) => void;
  onCancel: () => void;
}

/** Asks what a pawn becomes, over the board from the square where it arrives. */
export function PromotionChoice({ square, orientation, onChoose, onCancel }: Props) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);

  const side = square[1] === "8" ? "white" : "black";
  const file = square.charCodeAt(0) - 97;
  const fromTop = side === orientation;
  return (
    <div
      role="dialog"
      aria-label="Choose a piece for your pawn"
      className="absolute inset-0 z-20"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // Otherwise it would also leave the visitor's own moves.
        e.stopPropagation();
        onCancel();
      }}
    >
      <div
        aria-hidden
        onClick={onCancel}
        className="absolute inset-0 rounded-(--board-radius) bg-black/45"
      />
      <div
        className={`absolute flex w-[12.5%] shadow-lg ${fromTop ? "top-0 flex-col" : "bottom-0 flex-col-reverse"}`}
        style={{ left: `${(orientation === "white" ? file : 7 - file) * 12.5}%` }}
      >
        {CHOICES.map(({ piece, name }, i) => (
          <button
            key={piece}
            ref={i === 0 ? first : undefined}
            aria-label={name}
            onClick={() => onChoose(piece)}
            className="group relative aspect-square w-full focus-visible:z-10 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-[#1f1f1f]"
          >
            <span className="absolute inset-0 group-hover:hidden">
              <Paint color="#ffffff" />
            </span>
            <span className="absolute inset-0 hidden group-hover:block">
              <Paint color="#ffd84d" />
            </span>
            <span className="absolute inset-0">
              <Piece type={`${side[0]}${piece.toUpperCase()}`} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { preloadSounds, useSoundEnabled } from "@/lib/sound";

export function SoundToggle() {
  const [enabled, setEnabled] = useSoundEnabled();
  useEffect(() => void preloadSounds(), []);
  return (
    <button
      onClick={() => setEnabled(!enabled)}
      title={enabled ? "Turn sound off" : "Turn sound on"}
      className="flex items-center gap-2 rounded-full border border-line px-3.5 py-2 text-sm font-semibold"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5 text-accent"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
        {enabled ? (
          <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
        ) : (
          <path d="M17 9.5l5 5M22 9.5l-5 5" />
        )}
      </svg>
      {enabled ? "Sound on" : "Sound off"}
    </button>
  );
}

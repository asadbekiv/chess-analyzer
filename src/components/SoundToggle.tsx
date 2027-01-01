"use client";

import { useEffect } from "react";
import { preloadSounds, useSoundEnabled } from "@/lib/sound";

export function SoundToggle() {
  const [enabled, setEnabled] = useSoundEnabled();
  useEffect(() => void preloadSounds(), []);
  const label = enabled ? "Turn sound off" : "Turn sound on";
  return (
    <button
      onClick={() => setEnabled(!enabled)}
      aria-label={label}
      title={label}
      className="flex items-center justify-center rounded-md border border-line bg-panel px-3 py-2"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5"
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
    </button>
  );
}

"use client";

import { previewSounds, SOUND_SETS, useSoundSettings, type SoundSet } from "@/lib/sound";

/** Choosing a sound plays it, and turns sound on if it was off. */
export function SoundPicker() {
  const [{ set }, change] = useSoundSettings();
  return (
    <div className="flex items-center gap-2 text-sm">
      <label className="flex items-center gap-2">
        <span className="text-muted">Move sound</span>
        <select
          value={set}
          onChange={(e) => {
            const next = e.target.value as SoundSet;
            change({ set: next, enabled: true });
            previewSounds(next);
          }}
          className="rounded-md border border-line bg-panel px-3 py-1.5"
        >
          {SOUND_SETS.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button
        onClick={() => previewSounds(set)}
        className="rounded-md border border-line bg-panel px-3 py-1.5 font-medium"
      >
        Listen
      </button>
    </div>
  );
}

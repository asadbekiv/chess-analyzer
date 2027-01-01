"use client";

import { previewSounds, SOUND_SETS, useSoundSettings, type SoundSet } from "@/lib/sound";

/** Choosing a sound plays it, and turns sound on if it was off. */
export function SoundPicker() {
  const [{ set }, change] = useSoundSettings();

  function choose(next: SoundSet) {
    change({ set: next, enabled: true });
    previewSounds(next);
  }

  const index = SOUND_SETS.findIndex((s) => s.id === set);
  const button = "rounded-md border border-line bg-panel px-3 py-1.5 font-medium";
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-2">
        <span className="text-muted">Move sound</span>
        <select
          value={set}
          onChange={(e) => choose(e.target.value as SoundSet)}
          className="rounded-md border border-line bg-panel px-3 py-1.5"
        >
          {SOUND_SETS.map(({ id, name }, i) => (
            <option key={id} value={id}>
              {i + 1}. {name}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => previewSounds(set)} className={button}>
        Listen
      </button>
      <button
        onClick={() => choose(SOUND_SETS[(index + 1) % SOUND_SETS.length].id)}
        className={button}
      >
        Next sound
      </button>
    </div>
  );
}

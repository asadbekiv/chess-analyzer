import { useSyncExternalStore } from "react";
import { assetUrl } from "./assets";

// Recorded wood sounds by Kenney (https://kenney.nl), CC0 public domain.
type SoundName = "move" | "capture";
const VOLUME = 0.5;
/** A sound that would come later than this is skipped rather than played late. */
const MAX_DELAY_MS = 500;

const STORAGE_KEY = "chess-analyzer:v1:sound";
const listeners = new Set<() => void>();
let enabled: boolean | undefined;
let context: AudioContext | undefined;
let files: Record<SoundName, Promise<ArrayBuffer>> | undefined;
const decoded: Partial<Record<SoundName, Promise<AudioBuffer>>> = {};

function isEnabled(): boolean {
  if (enabled === undefined) {
    try {
      enabled = localStorage.getItem(STORAGE_KEY) !== "off";
    } catch {
      enabled = true;
    }
  }
  return enabled;
}

function setEnabled(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    // Storage is blocked; the choice lasts until the page is closed.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

/** Whether sound is on, and a function to change it. Shared by the whole page. */
export function useSoundEnabled(): [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribe, isEnabled, () => true), setEnabled];
}

/** Downloaded early, but only decoded once playing is allowed. */
function download(name: string): Promise<ArrayBuffer> {
  return fetch(assetUrl(`/sounds/${name}.mp3`)).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.arrayBuffer();
  });
}

/** Fetches the sounds ahead of time, so the first move isn't late. */
export function preloadSounds() {
  files ??= { move: download("move"), capture: download("capture") };
  // A failed download only means silence.
  Object.values(files).forEach((file) => file.catch(() => {}));
  return files;
}

/** Plays a move's sound if sound is on. Call it in response to a click or key. */
export async function playMoveSound(san: string) {
  if (!isEnabled()) return;
  const name: SoundName = san.includes("x") ? "capture" : "move";
  const asked = performance.now();
  try {
    const ctx = (context ??= new AudioContext());
    // Browsers suspend audio until the first interaction, and sometimes later.
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    // Decoding empties the buffer it's given, so it happens once, on a copy.
    decoded[name] ??= preloadSounds()[name].then((file) => ctx.decodeAudioData(file.slice(0)));
    const buffer = await decoded[name];
    if (performance.now() - asked > MAX_DELAY_MS) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = VOLUME;
    source.connect(gain).connect(ctx.destination);
    source.start();
  } catch {
    // No audio on this device; the board works the same without it.
  }
}

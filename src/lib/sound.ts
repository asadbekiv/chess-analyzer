import { useSyncExternalStore } from "react";
import { assetUrl } from "./assets";

/**
 * Folders in public/sounds; CREDITS.txt there has their sources and licenses.
 * The default sounds of Chess.com and Lichess aren't free to reuse.
 */
export const SOUND_SETS = [
  { id: "console", name: "Chess piece" },
  { id: "pychess", name: "Sharp tap" },
  { id: "pychess-soft", name: "Soft tap" },
  { id: "xboard", name: "Wood thunk" },
  { id: "xboard-pop", name: "Pop" },
  { id: "drop", name: "Drop" },
  { id: "tick", name: "Tick" },
  { id: "switch", name: "Switch" },
  { id: "sfx", name: "Click" },
  { id: "piano", name: "Piano" },
  { id: "nes", name: "Retro game" },
  { id: "futuristic", name: "Futuristic" },
] as const;
export type SoundSet = (typeof SOUND_SETS)[number]["id"];

interface SoundSettings {
  enabled: boolean;
  set: SoundSet;
}

const VOLUME = 0.5;
/** A sound that would come later than this is skipped rather than played late. */
const MAX_DELAY_MS = 500;
const ENABLED_KEY = "chess-analyzer:v1:sound";
const SET_KEY = "chess-analyzer:v2:sound-set";
const DEFAULTS: SoundSettings = { enabled: true, set: "console" };

const listeners = new Set<() => void>();
let settings: SoundSettings | undefined;
let context: AudioContext | undefined;
const files = new Map<string, Promise<ArrayBuffer>>();
const decoded = new Map<string, Promise<AudioBuffer>>();

function getSettings(): SoundSettings {
  if (!settings) {
    settings = DEFAULTS;
    try {
      const saved = localStorage.getItem(SET_KEY);
      settings = {
        enabled: localStorage.getItem(ENABLED_KEY) !== "off",
        set: SOUND_SETS.find((s) => s.id === saved)?.id ?? DEFAULTS.set,
      };
    } catch {
      // Storage is blocked; keep the defaults.
    }
  }
  return settings;
}

function changeSettings(change: Partial<SoundSettings>) {
  settings = { ...getSettings(), ...change };
  try {
    localStorage.setItem(ENABLED_KEY, settings.enabled ? "on" : "off");
    localStorage.setItem(SET_KEY, settings.set);
  } catch {
    // Storage is blocked; the choice lasts until the page is closed.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

/** The sound settings, and a function to change them. Shared by the whole page. */
export function useSoundSettings(): [SoundSettings, (change: Partial<SoundSettings>) => void] {
  return [useSyncExternalStore(subscribe, getSettings, () => DEFAULTS), changeSettings];
}

function download(path: string): Promise<ArrayBuffer> {
  let file = files.get(path);
  if (!file) {
    file = fetch(assetUrl(`/sounds/${path}.mp3`)).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    });
    files.set(path, file);
  }
  return file;
}

/** Fetches a set ahead of time, so the first move isn't late. */
export function preloadSounds(set: SoundSet) {
  // A failed download only means silence.
  for (const name of ["move", "capture"]) download(`${set}/${name}`).catch(() => {});
}

async function play(path: string, delaySeconds: number, maxWaitMs: number) {
  const asked = performance.now();
  try {
    const ctx = (context ??= new AudioContext());
    // Browsers suspend audio until the first interaction, and sometimes later.
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    let sound = decoded.get(path);
    if (!sound) {
      // Decoding empties the buffer it's given, so it gets a copy.
      sound = download(path).then((file) => ctx.decodeAudioData(file.slice(0)));
      decoded.set(path, sound);
    }
    const buffer = await sound;
    if (performance.now() - asked > maxWaitMs) return;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = VOLUME;
    source.connect(gain).connect(ctx.destination);
    source.start(ctx.currentTime + delaySeconds);
  } catch {
    // No audio on this device; the board works the same without it.
  }
}

/** Plays a move's sound if sound is on. Call it in response to a click or key. */
export function playMoveSound(san: string) {
  const { enabled, set } = getSettings();
  if (enabled) void play(`${set}/${san.includes("x") ? "capture" : "move"}`, 0, MAX_DELAY_MS);
}

/** Plays a move and then a capture, to show what a set sounds like. */
export function previewSounds(set: SoundSet) {
  void play(`${set}/move`, 0, 5000);
  void play(`${set}/capture`, 0.6, 5000);
}

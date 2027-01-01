import { useSyncExternalStore } from "react";

// Move sounds are synthesized, so there are no audio files to load or license.

const STORAGE_KEY = "chess-analyzer:v1:sound";
const listeners = new Set<() => void>();
let enabled: boolean | undefined;
let context: AudioContext | undefined;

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

/** A piece landing on a wooden board: a low thud under a short click. */
function knock(ctx: BaseAudioContext, at: number, pitch: number, volume: number) {
  const thud = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thud.frequency.setValueAtTime(pitch, at);
  thud.frequency.exponentialRampToValueAtTime(pitch / 2, at + 0.08);
  thudGain.gain.setValueAtTime(volume, at);
  thudGain.gain.exponentialRampToValueAtTime(0.001, at + 0.1);
  thud.connect(thudGain).connect(ctx.destination);
  thud.start(at);
  thud.stop(at + 0.1);

  const length = Math.ceil(ctx.sampleRate * 0.04);
  const noise = ctx.createBuffer(1, length, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4;
  const click = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const clickGain = ctx.createGain();
  click.buffer = noise;
  filter.type = "bandpass";
  filter.frequency.value = pitch * 7;
  clickGain.gain.value = volume;
  click.connect(filter).connect(clickGain).connect(ctx.destination);
  click.start(at);
}

function tone(ctx: BaseAudioContext, at: number, pitch: number, seconds: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.value = pitch;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.15, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

/** Schedules the sound for a move, chosen from its notation, e.g. "Qxf7#". */
export function scheduleMoveSound(ctx: BaseAudioContext, san: string, at: number) {
  if (san.startsWith("O-O")) {
    knock(ctx, at, 230, 0.4);
    knock(ctx, at + 0.11, 260, 0.4);
  } else if (san.includes("x")) {
    knock(ctx, at, 330, 0.5);
    knock(ctx, at + 0.045, 210, 0.45);
  } else {
    knock(ctx, at, 240, 0.45);
  }
  if (san.endsWith("#")) {
    tone(ctx, at + 0.08, 523, 0.25);
    tone(ctx, at + 0.22, 784, 0.45);
  } else if (san.endsWith("+")) {
    tone(ctx, at + 0.06, 880, 0.18);
  }
}

/** Plays a move's sound if sound is on. Call it in response to a click or key. */
export function playMoveSound(san: string) {
  if (!isEnabled()) return;
  try {
    context ??= new AudioContext();
    // Browsers suspend audio until the first interaction, and sometimes later.
    if (context.state !== "running") void context.resume().catch(() => {});
    scheduleMoveSound(context, san, context.currentTime);
  } catch {
    // No audio on this device; the board works the same without it.
  }
}

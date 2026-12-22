import type { SfxId } from "@tan-party/contracts";

export type SfxCategory = "hype" | "win" | "comedy" | "alert";

/** Array order is the hotkey order: 1 to 8. */
export const SFX: { id: SfxId; category: SfxCategory }[] = [
  { id: "drumroll", category: "hype" },
  { id: "fanfare", category: "win" },
  { id: "airhorn", category: "hype" },
  { id: "applause", category: "win" },
  { id: "badumtss", category: "comedy" },
  { id: "wrong", category: "alert" },
  { id: "countdown", category: "hype" },
  { id: "popcheer", category: "comedy" }
];

let context: AudioContext | null = null;
const playing = new Set<AudioScheduledSourceNode>();

/** Call from a tap once: browsers keep audio silent until the visitor interacts. */
export function unlockAudio(): AudioContext {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

export function stopAllSfx(): void {
  for (const node of playing) node.stop();
  playing.clear();
}

// shortcut: synthesized sounds, nothing to download or license; swap in AudioBuffers when real clips exist
export function playSfx(id: SfxId, volume: number): void {
  if (volume <= 0) return;
  const ctx = unlockAudio();
  const now = ctx.currentTime;

  const start = (
    source: AudioScheduledSourceNode,
    gain: GainNode,
    at: number,
    duration: number
  ) => {
    gain.connect(ctx.destination);
    source.start(at);
    source.stop(at + duration + 0.02);
    playing.add(source);
    source.onended = () => playing.delete(source);
  };
  const tone = (freq: number, delay: number, duration: number, type: OscillatorType, peak: number) => {
    const at = now + delay;
    const oscillator = new OscillatorNode(ctx, { type, frequency: freq });
    const gain = new GainNode(ctx, { gain: 0.001 });
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, peak * volume), at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    oscillator.connect(gain);
    start(oscillator, gain, at, duration);
  };
  const noise = (delay: number, duration: number, peak: number, frequency: number) => {
    const at = now + delay;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const gain = new GainNode(ctx, { gain: 0.001 });
    gain.gain.setValueAtTime(Math.max(0.002, peak * volume), at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    source.connect(new BiquadFilterNode(ctx, { type: "bandpass", frequency })).connect(gain);
    start(source, gain, at, duration);
  };

  switch (id) {
    case "drumroll":
      for (let i = 0; i < 64; i++) noise(i * 0.06, 0.05, 0.4, 280);
      break;
    case "fanfare":
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.1, 0.35, "triangle", 0.4));
      break;
    case "airhorn":
      [330, 440, 554].forEach((f) => tone(f, 0, 0.55, "sawtooth", 0.2));
      break;
    case "applause":
      for (let i = 0; i < 24; i++) noise(i * 0.09, 0.14, 0.3, 1800);
      break;
    case "badumtss":
      tone(130, 0, 0.14, "triangle", 0.5);
      tone(98, 0.16, 0.16, "triangle", 0.5);
      noise(0.34, 0.45, 0.35, 4200);
      break;
    case "wrong":
      tone(140, 0, 0.45, "sawtooth", 0.35);
      break;
    case "countdown":
      [0, 1, 2].forEach((t) => tone(440, t, 0.14, "square", 0.2));
      tone(880, 3, 0.4, "square", 0.25);
      break;
    case "popcheer":
      tone(580, 0, 0.09, "sine", 0.4);
      tone(920, 0.08, 0.18, "triangle", 0.35);
  }
}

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
let masterBus: DynamicsCompressorNode | null = null;
const playing = new Set<AudioScheduledSourceNode>();

/** Call from a tap once: browsers keep audio silent until the visitor interacts. */
export function unlockAudio(): AudioContext {
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

/** Shared limiter bus so overlapping stage cues never clip on venue speakers. */
function getMaster(ctx: AudioContext): AudioNode {
  if (!masterBus || masterBus.context !== ctx) {
    masterBus = new DynamicsCompressorNode(ctx, {
      threshold: -12,
      knee: 12,
      ratio: 6,
      attack: 0.005,
      release: 0.15
    });
    masterBus.connect(ctx.destination);
  }
  return masterBus;
}

const clips = new Map<string, Promise<AudioBuffer>>();

/** Downloads and decodes once, so a pad fires at once even on a slow venue network. */
export function loadClip(url: string): Promise<AudioBuffer> {
  let clip = clips.get(url);
  if (!clip) {
    clip = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`clip ${response.status}`);
      return unlockAudio().decodeAudioData(await response.arrayBuffer());
    });
    clip.catch(() => clips.delete(url));
    clips.set(url, clip);
  }
  return clip;
}

let music: { url: string; source: AudioBufferSourceNode; gain: GainNode; volume: number } | null = null;
let musicWanted: string | null = null;
const DUCKED = 0.2;

/** Turns the background music down while an effect plays over it. */
function duck(seconds: number): void {
  if (!music || !context) return;
  const { gain, volume } = music;
  const now = context.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(volume * DUCKED, now, 0.05);
  gain.gain.setTargetAtTime(volume, now + seconds, 0.4);
}

export function playClip(url: string, volume: number): void {
  if (volume <= 0) return;
  void loadClip(url)
    .then((buffer) => {
      const ctx = unlockAudio();
      const source = new AudioBufferSourceNode(ctx, { buffer });
      source.connect(new GainNode(ctx, { gain: volume })).connect(getMaster(ctx));
      source.start();
      playing.add(source);
      source.onended = () => playing.delete(source);
      duck(buffer.duration);
    })
    .catch(() => undefined);
}

/** Loops one background track, or silence for null. */
export function setMusic(url: string | null, volume: number): void {
  musicWanted = url;
  if (music && music.url === url) {
    music.volume = volume;
    music.gain.gain.setTargetAtTime(volume, unlockAudio().currentTime, 0.1);
    return;
  }
  try {
    music?.source.stop();
  } catch {
    /* already stopped */
  }
  music = null;
  if (!url) return;
  void loadClip(url)
    .then((buffer) => {
      // The MC may have changed track while this one was downloading
      if (musicWanted !== url || music) return;
      const ctx = unlockAudio();
      const source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
      const gain = new GainNode(ctx, { gain: volume });
      source.connect(gain).connect(getMaster(ctx));
      source.start();
      music = { url, source, gain, volume };
    })
    .catch(() => undefined);
}

export function stopAllSfx(): void {
  for (const node of playing) {
    try {
      node.stop();
    } catch {
      /* already stopped */
    }
  }
  playing.clear();
}

function createNoiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * duration)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Plays multi-layered procedural stage SFX through the shared limiter bus. */
export function playSfx(id: SfxId, volume: number): void {
  if (volume <= 0) return;
  const ctx = unlockAudio();
  const master = getMaster(ctx);
  const now = ctx.currentTime;
  duck(id === "drumroll" || id === "countdown" ? 4.2 : 2.2);

  const track = (source: AudioScheduledSourceNode, at: number, duration: number) => {
    source.start(at);
    source.stop(at + duration + 0.04);
    playing.add(source);
    source.onended = () => playing.delete(source);
  };

  const tone = (
    freq: number,
    delay: number,
    duration: number,
    type: OscillatorType,
    peak: number,
    options?: { detune?: number; endFreq?: number; attack?: number; filterFreq?: number }
  ) => {
    const at = now + delay;
    const attack = options?.attack ?? 0.015;
    const oscillator = new OscillatorNode(ctx, {
      type,
      frequency: freq,
      detune: options?.detune ?? 0
    });
    if (options?.endFreq !== undefined) {
      oscillator.frequency.setValueAtTime(freq, at);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), at + duration);
    }
    const gain = new GainNode(ctx, { gain: 0.001 });
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, peak * volume), at + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);

    let chain: AudioNode = oscillator;
    if (options?.filterFreq !== undefined) {
      const filter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: options.filterFreq, Q: 1.2 });
      chain = chain.connect(filter);
    }
    chain.connect(gain).connect(master);
    track(oscillator, at, duration);
  };

  const noise = (
    delay: number,
    duration: number,
    peak: number,
    frequency: number,
    filterType: BiquadFilterType = "bandpass",
    q = 1.1
  ) => {
    const at = now + delay;
    const source = new AudioBufferSourceNode(ctx, { buffer: createNoiseBuffer(ctx, duration) });
    const filter = new BiquadFilterNode(ctx, { type: filterType, frequency, Q: q });
    const gain = new GainNode(ctx, { gain: 0.001 });
    gain.gain.setValueAtTime(Math.max(0.002, peak * volume), at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + duration);
    source.connect(filter).connect(gain).connect(master);
    track(source, at, duration);
  };

  switch (id) {
    case "drumroll": {
      // Crescendo snare roll with tom body and final cymbal accent
      let offset = 0;
      for (let i = 0; i < 68; i++) {
        const progress = i / 67;
        const step = 0.068 - progress * 0.024;
        const hitPeak = 0.14 + progress * 0.34;
        noise(offset, 0.055, hitPeak, 900 + progress * 400, "bandpass", 1.2);
        noise(offset, 0.04, hitPeak * 0.45, 3600, "highpass", 0.7);
        tone(175 + progress * 25, offset, 0.05, "triangle", hitPeak * 0.35, { endFreq: 110, attack: 0.005 });
        offset += step;
      }
      noise(offset, 0.9, 0.42, 4200, "highpass", 0.5);
      tone(110, offset, 0.28, "triangle", 0.45, { endFreq: 58, attack: 0.006 });
      break;
    }
    case "fanfare": {
      // Bright brass-like major arpeggio resolving into a sustained chord
      const notes: [number, number, number][] = [
        [523.25, 0, 0.2],
        [659.25, 0.12, 0.2],
        [783.99, 0.24, 0.22],
        [1046.5, 0.38, 0.75]
      ];
      for (const [freq, delay, dur] of notes) {
        tone(freq, delay, dur, "sawtooth", 0.2, { detune: -6, filterFreq: 2800, attack: 0.02 });
        tone(freq, delay, dur, "sawtooth", 0.2, { detune: 6, filterFreq: 2800, attack: 0.02 });
        tone(freq * 0.5, delay, dur, "triangle", 0.18, { attack: 0.02 });
      }
      tone(523.25, 0.38, 0.72, "triangle", 0.16, { attack: 0.03 });
      tone(659.25, 0.38, 0.72, "triangle", 0.16, { attack: 0.03 });
      tone(783.99, 0.38, 0.72, "triangle", 0.16, { attack: 0.03 });
      noise(0.38, 0.45, 0.12, 5500, "highpass", 0.5);
      break;
    }
    case "airhorn": {
      // Iconic punchy stadium horn chord with subtle attack pitch lift
      const chord = [330, 415.3, 493.88, 659.25];
      const blasts: [number, number][] = [
        [0, 0.18],
        [0.21, 0.18],
        [0.42, 0.65]
      ];
      for (const [delay, dur] of blasts) {
        for (const freq of chord) {
          tone(freq * 0.96, delay, dur, "sawtooth", 0.14, { detune: -7, endFreq: freq, filterFreq: 2600, attack: 0.01 });
          tone(freq * 0.96, delay, dur, "sawtooth", 0.14, { detune: 7, endFreq: freq, filterFreq: 2600, attack: 0.01 });
        }
      }
      break;
    }
    case "applause": {
      // Layered crowd clap bursts with varied resonant frequencies and natural tail
      for (let i = 0; i < 40; i++) {
        const progress = i / 39;
        const jitter = (i % 5) * 0.014;
        const delay = progress * 1.9 + jitter;
        const env = progress < 0.2 ? 0.5 + progress * 2.5 : 1 - (progress - 0.2) * 0.85;
        const freq = 1400 + (i % 4) * 420;
        noise(delay, 0.12 + (i % 3) * 0.04, 0.24 * env, freq, "bandpass", 1.3);
      }
      break;
    }
    case "badumtss": {
      // Punchy tom + snare "ba-dum" followed by crisp metallic hi-hat/cymbal "tss"
      tone(160, 0, 0.14, "triangle", 0.5, { endFreq: 95, attack: 0.004 });
      noise(0, 0.07, 0.25, 1600, "bandpass", 1.2);
      tone(118, 0.17, 0.2, "triangle", 0.52, { endFreq: 68, attack: 0.004 });
      noise(0.17, 0.06, 0.2, 1200, "bandpass", 1.1);
      noise(0.36, 0.6, 0.34, 4800, "highpass", 0.7);
      noise(0.36, 0.48, 0.18, 7200, "bandpass", 1.8);
      break;
    }
    case "wrong": {
      // Classic two-step game-show buzzer
      tone(165, 0, 0.24, "sawtooth", 0.28, { detune: -10, filterFreq: 950, attack: 0.008 });
      tone(155, 0, 0.24, "square", 0.2, { detune: 8, filterFreq: 850, attack: 0.008 });
      tone(128, 0.26, 0.42, "sawtooth", 0.3, { detune: -12, endFreq: 108, filterFreq: 820, attack: 0.008 });
      tone(120, 0.26, 0.42, "square", 0.22, { detune: 10, endFreq: 102, filterFreq: 720, attack: 0.008 });
      break;
    }
    case "countdown": {
      // Crisp 3-2-1 countdown pips followed by bright "GO!" chime
      for (let t = 0; t < 3; t++) {
        tone(440, t, 0.14, "triangle", 0.32, { attack: 0.006 });
        tone(880, t, 0.06, "sine", 0.14, { attack: 0.004 });
      }
      tone(880, 3, 0.48, "triangle", 0.36, { attack: 0.008 });
      tone(1318.5, 3, 0.45, "sine", 0.22, { attack: 0.01 });
      tone(1760, 3, 0.42, "sine", 0.16, { attack: 0.012 });
      break;
    }
    case "popcheer": {
      // Cork pop sweep + sparkling upward triad chime
      tone(220, 0, 0.09, "sine", 0.44, { endFreq: 760, attack: 0.004 });
      noise(0.01, 0.04, 0.2, 2400, "bandpass", 1.5);
      tone(587.33, 0.09, 0.18, "triangle", 0.3, { attack: 0.008 });
      tone(783.99, 0.16, 0.22, "triangle", 0.3, { attack: 0.008 });
      tone(1174.66, 0.23, 0.32, "sine", 0.28, { attack: 0.01 });
      break;
    }
  }
}

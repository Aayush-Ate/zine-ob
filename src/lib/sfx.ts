/**
 * Notion/Obsidian-style micro sound effects, synthesized with WebAudio so the
 * app ships zero audio assets. Every effect is a short stacked-oscillator blip
 * through a gentle gain envelope, capped volume, and a shared AudioContext
 * created lazily after user gesture (the Tauri webview qualifies).
 */

let ctx: AudioContext | null = null;
let enabled = true;

try {
  enabled = localStorage.getItem("zine-sfx") !== "off";
} catch {
  // localStorage unavailable — keep sounds on.
}

export function isSfxEnabled() {
  return enabled;
}

export function setSfxEnabled(next: boolean) {
  enabled = next;
  try {
    localStorage.setItem("zine-sfx", next ? "on" : "off");
  } catch {
    // Ignore storage failures; runtime state still updates.
  }
}

function audioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    return ctx;
  } catch {
    return null;
  }
}

interface BlipOptions {
  freq: number;
  freqEnd?: number;
  duration?: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

function blip({ freq, freqEnd, duration = 0.08, type = "sine", gain = 0.04, delay = 0 }: BlipOptions) {
  const ac = audioCtx();
  if (!ac || !enabled) return;

  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t0 = ac.currentTime + delay;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + duration);
  }

  // Fast attack, smooth decay — the "soft tick" that makes UI sounds feel
  // like Notion's rather than arcade beeps.
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Toolbar button / sidebar item press — quiet woody tick. */
export const sfxClick = () => {
  blip({ freq: 620, freqEnd: 480, duration: 0.055, type: "triangle", gain: 0.035 });
};

/** View-mode toggle (Write / Read / Split) — two-note confirm. */
export const sfxToggle = () => {
  blip({ freq: 523, duration: 0.06, type: "sine", gain: 0.04 });
  blip({ freq: 784, duration: 0.08, type: "sine", gain: 0.035, delay: 0.055 });
};

/** Note saved / updated — soft double blip ascending. */
export const sfxSave = () => {
  blip({ freq: 587, duration: 0.07, type: "sine", gain: 0.03 });
  blip({ freq: 880, duration: 0.09, type: "sine", gain: 0.028, delay: 0.07 });
};

/** Plugin installed / index refreshed — triad arpeggio. */
export const sfxSuccess = () => {
  blip({ freq: 523, duration: 0.08, type: "sine", gain: 0.035 });
  blip({ freq: 659, duration: 0.08, type: "sine", gain: 0.035, delay: 0.08 });
  blip({ freq: 784, duration: 0.12, type: "sine", gain: 0.04, delay: 0.16 });
};

/** Note deleted / archived — descending minor pair. */
export const sfxDelete = () => {
  blip({ freq: 440, freqEnd: 330, duration: 0.09, type: "triangle", gain: 0.038 });
  blip({ freq: 330, freqEnd: 247, duration: 0.1, type: "triangle", gain: 0.03, delay: 0.07 });
};

/** Error / failure — low muted buzz. */
export const sfxError = () => {
  blip({ freq: 196, duration: 0.12, type: "sawtooth", gain: 0.028 });
  blip({ freq: 185, duration: 0.12, type: "sawtooth", gain: 0.025, delay: 0.1 });
};

/** Theme switch — airy sweep. */
export const sfxTheme = () => {
  blip({ freq: 320, freqEnd: 960, duration: 0.14, type: "sine", gain: 0.03 });
};

/** New note created — paper pop. */
export const sfxNew = () => {
  blip({ freq: 700, freqEnd: 1050, duration: 0.07, type: "triangle", gain: 0.038 });
};

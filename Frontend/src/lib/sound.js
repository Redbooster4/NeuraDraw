const SOUND_STORAGE_KEY = "neuradraw:sound";

let audioCtx = null;

export function isSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

export function setSoundEnabled(enabled) {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Ignore storage errors in private contexts.
  }
}

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, { type = "triangle", freqStart, freqEnd, startTime, duration, volume = 0.08 }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, startTime);
  if (freqEnd) {
    osc.frequency.exponentialRampToValueAtTime(freqEnd, startTime + duration);
  }
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume, startTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

export function playSound(kind) {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  if (kind === "click") {
    playTone(ctx, { type: "triangle", freqStart: 280, freqEnd: 140, startTime: now, duration: 0.055, volume: 0.07 });
    return;
  }

  if (kind === "join") {
    playTone(ctx, { type: "sine", freqStart: 523.25, startTime: now, duration: 0.11, volume: 0.07 });
    playTone(ctx, { type: "sine", freqStart: 659.25, startTime: now + 0.075, duration: 0.16, volume: 0.07 });
    return;
  }

  if (kind === "guess") {
    playTone(ctx, { type: "triangle", freqStart: 392.0, startTime: now, duration: 0.09, volume: 0.065 });
    playTone(ctx, { type: "triangle", freqStart: 493.88, startTime: now + 0.07, duration: 0.12, volume: 0.065 });
    return;
  }

  if (kind === "celebrate") {
    playTone(ctx, { type: "triangle", freqStart: 523.25, startTime: now, duration: 0.11, volume: 0.07 });
    playTone(ctx, { type: "triangle", freqStart: 659.25, startTime: now + 0.08, duration: 0.11, volume: 0.07 });
    playTone(ctx, { type: "triangle", freqStart: 783.99, startTime: now + 0.16, duration: 0.22, volume: 0.08 });
  }
}

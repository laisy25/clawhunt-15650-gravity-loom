let context = null;
let muted = false;

function ensureContext() {
  if (muted) return null;
  if (!context) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    context = new AudioContextClass();
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

function tone(ctx, frequency, startOffset, duration, options = {}) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = options.type || 'sine';
  oscillator.frequency.setValueAtTime(frequency, ctx.currentTime + startOffset);
  if (options.endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(
      options.endFrequency,
      ctx.currentTime + startOffset + duration
    );
  }
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(
    options.gain ?? 0.06,
    ctx.currentTime + startOffset + 0.015
  );
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    ctx.currentTime + startOffset + duration
  );
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(ctx.currentTime + startOffset);
  oscillator.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function setMuted(value) {
  muted = Boolean(value);
}

export function isMuted() {
  return muted;
}

export function playFlip(direction = 'down') {
  const ctx = ensureContext();
  if (!ctx) return;
  const base = direction === 'up' ? 170 : direction === 'down' ? 128 : 148;
  tone(ctx, base, 0, 0.1, { type: 'triangle', gain: 0.035, endFrequency: base * 0.72 });
}

export function playCollect() {
  const ctx = ensureContext();
  if (!ctx) return;
  tone(ctx, 660, 0, 0.14, { type: 'sine', gain: 0.05 });
  tone(ctx, 990, 0.08, 0.2, { type: 'sine', gain: 0.035 });
}

export function playWin() {
  const ctx = ensureContext();
  if (!ctx) return;
  [392, 523.25, 659.25, 783.99].forEach((frequency, index) => {
    tone(ctx, frequency, index * 0.1, 0.28, { type: 'triangle', gain: 0.05 });
  });
}

export function playFail() {
  const ctx = ensureContext();
  if (!ctx) return;
  tone(ctx, 180, 0, 0.24, { type: 'sawtooth', gain: 0.035, endFrequency: 74 });
  tone(ctx, 120, 0.16, 0.32, { type: 'sawtooth', gain: 0.025, endFrequency: 55 });
}

export function playClick() {
  const ctx = ensureContext();
  if (!ctx) return;
  tone(ctx, 420, 0, 0.05, { type: 'square', gain: 0.018 });
}

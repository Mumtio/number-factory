/* Tiny synthesized kitchen sounds. No files, nothing loud, one mute switch. */
let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem('nnc-mute') === '1';
} catch {
  // no storage: sound starts on
}

export const isMuted = () => muted;
export function setMuted(v: boolean) {
  muted = v;
  try {
    localStorage.setItem('nnc-mute', v ? '1' : '0');
  } catch {
    // storage can be unavailable; the switch still works for this visit
  }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export type Sfx = 'pick' | 'drop' | 'snap' | 'snip' | 'trash' | 'nope' | 'blip' | 'win' | 'wrong' | 'spill';

/** The one shared audio context, created on first use (after a user gesture). */
export function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function sfx(kind: Sfx, n = 0) {
  if (muted || !audio()) return;
  switch (kind) {
    case 'pick': return tone(520, 0.06, 'triangle', 0.06, 120);
    case 'drop': return tone(330, 0.09, 'triangle', 0.08, -80);
    case 'snap': tone(660, 0.05, 'square', 0.035); return tone(990, 0.06, 'triangle', 0.05, 0, 0.04);
    case 'snip': return tone(880, 0.07, 'sawtooth', 0.025, -500);
    case 'trash': return tone(240, 0.16, 'triangle', 0.07, -140);
    case 'nope': tone(200, 0.08, 'square', 0.03); return tone(170, 0.1, 'square', 0.03, 0, 0.09);
    case 'blip': return tone(300 + Math.min(Math.abs(n), 120) * 6, 0.08, 'triangle', 0.05);
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.07, 0, i * 0.09)); return;
    case 'wrong': tone(300, 0.18, 'triangle', 0.06, -120); return tone(220, 0.25, 'triangle', 0.06, -80, 0.16);
    case 'spill': return tone(500, 0.4, 'sine', 0.06, -420);
  }
}

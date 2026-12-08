/*
 * A small original lofi loop, synthesized live: warm electric-piano chords,
 * a round bass, lazy swung drums, a sparse melody, vinyl crackle and a gentle
 * tape wobble. 78 BPM, eight bars, two progressions. No audio files.
 */
import { audio } from './sound';

const BPM = 78;
const STEP = 60 / BPM / 4; // one sixteenth
const BAR = STEP * 16;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

type Chord = { bass: number; notes: number[] };
// Dm9  G13  Cmaj9  Am9   |   Fmaj7  Em7  Dm9  G7sus
const PROG: Chord[] = [
  { bass: 38, notes: [53, 57, 60, 64] },
  { bass: 43, notes: [53, 59, 64, 67] },
  { bass: 36, notes: [52, 55, 59, 62] },
  { bass: 45, notes: [55, 60, 64, 71] },
  { bass: 41, notes: [52, 57, 60, 64] },
  { bass: 40, notes: [50, 55, 59, 62] },
  { bass: 38, notes: [53, 57, 60, 64] },
  { bass: 43, notes: [53, 60, 62, 65] },
];
const SCALE = [72, 74, 76, 79, 81, 84];

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let warm: BiquadFilterNode | null = null;
let verb: ConvolverNode | null = null;
let wobble: GainNode | null = null;
let noise: AudioBuffer | null = null;
let crackle: AudioBufferSourceNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let nextStep = 0;
let stepIndex = 0;
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function build(c: AudioContext) {
  master = c.createGain();
  master.gain.value = 0;
  warm = c.createBiquadFilter();
  warm.type = 'lowpass';
  warm.frequency.value = 5200;
  warm.connect(master).connect(c.destination);
  // short dark room reverb
  const len = Math.floor(c.sampleRate * 2.2);
  const ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  verb = c.createConvolver();
  verb.buffer = ir;
  const wet = c.createGain();
  wet.gain.value = 0.32;
  verb.connect(wet).connect(warm);
  // tape wobble: a slow LFO that every piano voice listens to
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.45;
  wobble = c.createGain();
  wobble.gain.value = 7;
  lfo.connect(wobble);
  lfo.start();
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
}

function out(dry: number, wet: number): GainNode | null {
  if (!ac || !warm || !verb) return null;
  const g = ac.createGain();
  g.gain.value = 1;
  const d = ac.createGain();
  d.gain.value = dry;
  const w = ac.createGain();
  w.gain.value = wet;
  g.connect(d).connect(warm);
  g.connect(w).connect(verb);
  return g;
}

function keys(n: number, t: number, dur: number, vol: number) {
  if (!ac || !wobble) return;
  const bus = out(0.8, 0.6);
  if (!bus) return;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(2400, t);
  lp.frequency.exponentialRampToValueAtTime(900, t + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  lp.connect(g).connect(bus);
  for (const [type, mult, det, lvl] of [['sine', 1, -4, 1], ['triangle', 1, 5, 0.45], ['sine', 2, 2, 0.12]] as const) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = midi(n) * mult;
    o.detune.value = det;
    wobble.connect(o.detune);
    const og = ac.createGain();
    og.gain.value = lvl;
    o.connect(og).connect(lp);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

function bass(n: number, t: number, dur: number) {
  if (!ac) return;
  const bus = out(1, 0.05);
  if (!bus) return;
  const o = ac.createOscillator();
  o.type = 'sine';
  o.frequency.value = midi(n);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function kick(t: number, vol = 0.5) {
  if (!ac) return;
  const bus = out(1, 0);
  if (!bus) return;
  const o = ac.createOscillator();
  o.frequency.setValueAtTime(120, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + 0.35);
}

function hiss(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, wet = 0.1) {
  if (!ac || !noise) return;
  const bus = out(1, wet);
  if (!bus) return;
  const s = ac.createBufferSource();
  s.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(bus);
  s.start(t, rand() * 0.5);
  s.stop(t + dur + 0.02);
}

function snare(t: number) {
  hiss(t, 0.22, 0.16, 'bandpass', 1700, 0.35);
  if (!ac) return;
  const bus = out(1, 0.2);
  if (!bus) return;
  const o = ac.createOscillator();
  o.frequency.setValueAtTime(190, t);
  o.frequency.exponentialRampToValueAtTime(140, t + 0.1);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + 0.14);
}

function startCrackle() {
  if (!ac || !noise || !warm) return;
  crackle = ac.createBufferSource();
  crackle.buffer = noise;
  crackle.loop = true;
  const f = ac.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 3000;
  const g = ac.createGain();
  g.gain.value = 0.012;
  crackle.connect(f).connect(g).connect(warm);
  crackle.start();
}

function schedule(step: number, t: number) {
  const bar = Math.floor(step / 16) % PROG.length;
  const s = step % 16;
  const ch = PROG[bar];
  if (!ch) return;
  // lazy swing on the off-beat eighths
  const sw = s % 4 === 2 ? STEP * 0.34 : 0;
  const tt = t + sw;
  if (s === 0) {
    ch.notes.forEach((n, i) => keys(n, t + i * 0.018, BAR * 0.55, 0.07));
    bass(ch.bass, t, STEP * 6);
  }
  if (s === 6 && rand() < 0.7) ch.notes.slice(1).forEach((n, i) => keys(n, tt + i * 0.015, BAR * 0.35, 0.045));
  if (s === 10) bass(ch.bass + (rand() < 0.5 ? 12 : 7), tt, STEP * 5);
  // drums
  if (s === 0 || (s === 7 && rand() < 0.5) || s === 10) kick(tt, s === 0 ? 0.5 : 0.38);
  if (s === 4 || s === 12) snare(tt);
  if (s % 2 === 0) hiss(tt, 0.05, s % 4 === 0 ? 0.05 : 0.03, 'highpass', 7000);
  if (s === 14 && rand() < 0.3) hiss(tt, 0.25, 0.03, 'highpass', 6000);
  // a sparse melody that wanders over the chords
  if ((s === 3 || s === 8 || s === 13) && rand() < 0.38) {
    const n = SCALE[Math.floor(rand() * SCALE.length)] ?? 72;
    keys(n, tt, STEP * 5, 0.04);
  }
  // vinyl pops
  if (rand() < 0.04) hiss(t + rand() * STEP, 0.01, 0.12, 'highpass', 2500, 0);
}

function tick() {
  if (!ac) return;
  while (nextStep < ac.currentTime + 0.25) {
    schedule(stepIndex, nextStep);
    stepIndex = (stepIndex + 1) % (16 * PROG.length);
    nextStep += STEP;
  }
}

export function startMusic() {
  if (timer) return;
  ac = audio();
  if (!ac) return;
  if (!master) build(ac);
  if (!master) return;
  const now = ac.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0.5, now + 2.5);
  startCrackle();
  nextStep = now + 0.1;
  stepIndex = 0;
  timer = setInterval(tick, 60);
}

export function stopMusic() {
  if (!timer || !ac || !master) return;
  clearInterval(timer);
  timer = null;
  const now = ac.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(0, now + 0.6);
  crackle?.stop(now + 0.7);
  crackle = null;
}

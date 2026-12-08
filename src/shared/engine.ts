/*
 * The noodle machine. A number leaves the cat machine, travels along wires,
 * and every block it enters changes it. Checks send it out of one of two dots.
 * Shared by the client (animation), the server (verifying a score) and the
 * offline puzzle generator (proving par).
 */

export type BlockType = string;

export type BlockDef = {
  label: string;
  cap: string;
  color: string;
  outs: readonly string[];
  n?: number;
  apply: (v: number) => { v: number; port: string };
};

const C = {
  add: '#f3d38a',
  sub: '#a8cde6',
  mul: '#a9d9a8',
  sq: '#c9b5e6',
  chk: '#efadb8',
  flip: '#f3c194',
  div: '#9fd6cf',
  root: '#e3b6dc',
  cube: '#b9a8e0',
  dsum: '#f0cfa6',
  mod: '#b3d9c6',
  app: '#d9c6e8',
};

const one = ['out'] as const;
const two = ['yes', 'no'] as const;

function reverseDigits(v: number): number {
  const s = String(Math.abs(v)).split('').reverse().join('');
  return (v < 0 ? -1 : 1) * Number(s);
}

function digitSum(v: number): number {
  let s = 0;
  for (const ch of String(Math.abs(v))) s += Number(ch);
  return s;
}

/** Block types are tiny strings so puzzles stay compact: add3, sub1, mul2, div2, mod3, app1, sq, cube, root,
 * dsum, flip, gt20, lt5, even. Division, remainders and roots round down, so the number is always whole. */
export function blockDef(type: BlockType): BlockDef {
  const m = /^(add|sub|mul|div|mod|app|gt|lt)(\d+)$/.exec(type);
  if (m) {
    const op = m[1];
    const n = Number(m[2]);
    if (op === 'add') return { label: '+' + n, cap: 'ADD', color: C.add, outs: one, apply: (v) => ({ v: v + n, port: 'out' }) };
    if (op === 'sub') return { label: '−' + n, cap: 'TAKE', color: C.sub, outs: one, apply: (v) => ({ v: v - n, port: 'out' }) };
    if (op === 'mul') return { label: '×' + n, cap: n === 2 ? 'DOUBLE' : n === 3 ? 'TRIPLE' : 'TIMES', color: C.mul, outs: one, apply: (v) => ({ v: v * n, port: 'out' }) };
    if (op === 'div') return { label: '÷' + n, cap: n === 2 ? 'HALVE' : 'SPLIT', color: C.div, outs: one, apply: (v) => ({ v: Math.floor(v / n), port: 'out' }) };
    if (op === 'mod') return { label: '%' + n, cap: 'LEFTOVER', color: C.mod, outs: one, apply: (v) => ({ v: n ? ((v % n) + n) % n : v, port: 'out' }) };
    if (op === 'app') return { label: '&' + n, cap: 'STICK ON', color: C.app, outs: one, apply: (v) => ({ v: v * 10 + (v < 0 ? -n : n), port: 'out' }) };
    if (op === 'gt') return { label: '>' + n, cap: 'CHECK', n, color: C.chk, outs: two, apply: (v) => ({ v, port: v > n ? 'yes' : 'no' }) };
    return { label: '<' + n, cap: 'CHECK', n, color: C.chk, outs: two, apply: (v) => ({ v, port: v < n ? 'yes' : 'no' }) };
  }
  if (type === 'sq') return { label: 'x²', cap: 'SQUARE', color: C.sq, outs: one, apply: (v) => ({ v: v * v, port: 'out' }) };
  if (type === 'root') return { label: '√', cap: 'ROOT', color: C.root, outs: one, apply: (v) => ({ v: Math.floor(Math.sqrt(Math.max(0, v))), port: 'out' }) };
  if (type === 'cube') return { label: 'x³', cap: 'CUBE', color: C.cube, outs: one, apply: (v) => ({ v: v * v * v, port: 'out' }) };
  if (type === 'dsum') return { label: 'Σ', cap: 'DIGITS', color: C.dsum, outs: one, apply: (v) => ({ v: digitSum(v), port: 'out' }) };
  if (type === 'even') return { label: '2?', cap: 'EVEN?', color: C.chk, outs: two, apply: (v) => ({ v, port: v % 2 === 0 ? 'yes' : 'no' }) };
  if (type === 'flip') return { label: '⇄', cap: 'FLIP', color: C.flip, outs: one, apply: (v) => ({ v: reverseDigits(v), port: 'out' }) };
  throw new Error('Unknown block type ' + type);
}

export function isBlockType(type: string): boolean {
  return /^(add|sub|mul|div|mod|app|gt|lt)\d{1,3}$/.test(type) || ['sq', 'cube', 'root', 'dsum', 'flip', 'even'].includes(type);
}

export const isCheck = (type: BlockType): boolean => /^(gt|lt)\d+$/.test(type) || type === 'even';

/** One plain-language sentence per block type, for the help card. */
export function blockHelp(type: BlockType): string {
  const d = blockDef(type);
  if (type === 'sq') return 'multiplies the number by itself';
  if (type === 'root') return 'square root, rounded down: 50 becomes 7';
  if (type === 'flip') return 'reverses the digits: 12 becomes 21';
  if (type === 'cube') return 'multiplies the number by itself twice: 3 becomes 27';
  if (type === 'dsum') return 'adds up the digits: 47 becomes 11';
  if (type === 'even') return 'green dot if the number is even, red dot if odd';
  if (type.startsWith('mod')) return 'what is left over after dividing by ' + type.slice(3) + ': 7 becomes ' + (7 % Number(type.slice(3)));
  if (type.startsWith('app')) return 'sticks a ' + type.slice(3) + ' on the end: 4 becomes 4' + type.slice(3);
  if (isCheck(type)) return 'green dot if ' + (type.startsWith('gt') ? 'more than ' : 'less than ') + d.n + ', red dot if not';
  if (type.startsWith('add')) return 'adds ' + type.slice(3);
  if (type.startsWith('sub')) return 'takes away ' + type.slice(3);
  if (type.startsWith('div')) return 'divides by ' + type.slice(3) + ', rounded down: 7 becomes ' + Math.floor(7 / Number(type.slice(3)));
  return 'multiplies by ' + type.slice(3);
}

export type Puzzle = {
  /** Order number. Daily orders count from 1; practice levels are negative. */
  day: number;
  name: string;
  source: number;
  target: number;
  /** Coins: the most blocks you may place. */
  limit: number;
  /** The fewest blocks that can serve the order, proven by search. */
  par: number;
  blocks: BlockType[];
  /** Block types in one par recipe; shown as a hint. */
  recipe?: BlockType[];
  intro?: string;
  tier?: number;
};

export type GraphNode = { id: string; type: string; x?: number; y?: number };
export type Wire = { id?: string; from: { n: string; p: string }; to: string };
export type Graph = { nodes: GraphNode[]; wires: Wire[] };

export type SimEvent =
  | { k: 'move'; wire: string; value: number }
  | { k: 'process'; node: string; value: number; port: string }
  | { k: 'arrive'; node: string; value: number };

export type SimResult = {
  status: 'win' | 'wrong' | 'spill' | 'burnt';
  value: number;
  at?: string;
  port?: string;
  events: SimEvent[];
  /** How many blocks the number passed through. */
  steps: number;
};

export const MAX_MOVES = 48;
export const MAX_VALUE = 9999;

export function simulate(nodes: readonly GraphNode[], wires: readonly Wire[], source: number, target: number): SimResult {
  const events: SimEvent[] = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let cur = 'src';
  let port = 'out';
  let value = source;
  let moves = 0;
  let steps = 0;
  for (;;) {
    if (++moves > MAX_MOVES) return { status: 'burnt', value, events, steps };
    const w = wires.find((x) => x.from.n === cur && x.from.p === port);
    if (!w) return { status: 'spill', value, at: cur, port, events, steps };
    events.push({ k: 'move', wire: w.id ?? '', value });
    const next = byId.get(w.to);
    if (!next) return { status: 'spill', value, at: cur, port, events, steps };
    if (next.type === 'output') {
      events.push({ k: 'arrive', node: next.id, value });
      return { status: value === target ? 'win' : 'wrong', value, events, steps };
    }
    const r = blockDef(next.type).apply(value);
    value = r.v;
    steps++;
    events.push({ k: 'process', node: next.id, value, port: r.port });
    if (Math.abs(value) > MAX_VALUE) return { status: 'burnt', value, events, steps };
    cur = next.id;
    port = r.port;
  }
}

/** Checks a submitted machine against a puzzle. Returns the cost or a reason it fails. */
export function verify(p: Puzzle, g: Graph): { ok: true; cost: number; steps: number } | { ok: false; reason: string } {
  if (!Array.isArray(g.nodes) || !Array.isArray(g.wires)) return { ok: false, reason: 'bad graph' };
  if (g.nodes.length > 40 || g.wires.length > 80) return { ok: false, reason: 'too big' };
  const ids = new Set<string>();
  let cost = 0;
  let hasSrc = false;
  let hasOut = false;
  for (const n of g.nodes) {
    if (typeof n.id !== 'string' || typeof n.type !== 'string' || ids.has(n.id)) return { ok: false, reason: 'bad node' };
    ids.add(n.id);
    if (n.type === 'source') {
      if (n.id !== 'src') return { ok: false, reason: 'bad source' };
      hasSrc = true;
    } else if (n.type === 'output') {
      hasOut = true;
    } else {
      if (!p.blocks.includes(n.type)) return { ok: false, reason: 'block not on shelf' };
      cost++;
    }
  }
  if (!hasSrc || !hasOut) return { ok: false, reason: 'missing ends' };
  if (cost > p.limit) return { ok: false, reason: 'over budget' };
  const wires: Wire[] = g.wires.map((w, i) => ({ id: 'w' + i, from: { n: String(w.from?.n), p: String(w.from?.p) }, to: String(w.to) }));
  const r = simulate(g.nodes, wires, p.source, p.target);
  if (r.status !== 'win') return { ok: false, reason: r.status };
  return { ok: true, cost, steps: r.steps };
}

export function stars(cost: number, par: number): number {
  return cost <= par ? 3 : cost === par + 1 ? 2 : 1;
}

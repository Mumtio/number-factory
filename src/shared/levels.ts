/* Player-made levels: what may go in one, and how its par is proven. */
import { blockDef, isBlockType, MAX_MOVES, MAX_VALUE, type Puzzle } from './engine';
import { solveShelf } from './solver';

/** Order numbers from here up are player-made levels, so they never collide with daily orders. */
export const CUSTOM_BASE = 100000;

export type LevelDraft = { name: string; source: number; target: number; blocks: string[]; limit: number };

/** The block kinds a builder can pick. Kinds with a number take n in [min, max]. */
export const KINDS: { kind: string; min?: number; max?: number; def?: number }[] = [
  { kind: 'add', min: 1, max: 20, def: 3 },
  { kind: 'sub', min: 1, max: 20, def: 1 },
  { kind: 'mul', min: 2, max: 10, def: 2 },
  { kind: 'div', min: 2, max: 10, def: 2 },
  { kind: 'mod', min: 2, max: 10, def: 3 },
  { kind: 'app', min: 0, max: 9, def: 1 },
  { kind: 'sq' },
  { kind: 'cube' },
  { kind: 'root' },
  { kind: 'dsum' },
  { kind: 'flip' },
  { kind: 'gt', min: 1, max: 99, def: 20 },
  { kind: 'lt', min: 1, max: 99, def: 10 },
  { kind: 'even' },
];

export const MAX_BLOCKS = 5;
export const MAX_SEARCH = 4;

/** Checks a draft is well formed. Returns a reason, or null when it is fine. */
export function draftProblem(d: LevelDraft): string | null {
  if (!Number.isInteger(d.source) || d.source < 0 || d.source > 999) return 'Start must be 0 to 999.';
  if (!Number.isInteger(d.target) || d.target < 0 || d.target > MAX_VALUE) return `Goal must be 0 to ${MAX_VALUE}.`;
  if (d.source === d.target) return 'Start and goal must differ.';
  if (!Array.isArray(d.blocks) || d.blocks.length < 1) return 'Pick at least one block.';
  if (d.blocks.length > MAX_BLOCKS) return `At most ${MAX_BLOCKS} blocks.`;
  if (new Set(d.blocks).size !== d.blocks.length) return 'Each block only once.';
  if (!d.blocks.every((t) => typeof t === 'string' && isBlockType(t))) return 'Unknown block.';
  if (!Number.isInteger(d.limit) || d.limit < 1 || d.limit > 8) return 'Coins must be 1 to 8.';
  if (typeof d.name !== 'string' || d.name.trim().length < 2 || d.name.length > 40) return 'Give it a name (2 to 40 letters).';
  return null;
}

/** The cheapest machine for the draft, by exhaustive search up to MAX_SEARCH blocks. */
export function findPar(d: Pick<LevelDraft, 'source' | 'target' | 'blocks'>): { par: number; recipe: string[] } | null {
  const found = solveShelf(d.blocks, d.blocks.map(blockDef), d.source, MAX_SEARCH, { moves: MAX_MOVES, value: MAX_VALUE }, d.target);
  const f = found.get(d.target);
  return f ? { par: f.k, recipe: f.types } : null;
}

/** Builds a playable puzzle from a checked draft, or explains why it cannot be one. */
export function buildLevel(d: LevelDraft, id: number): { ok: true; puzzle: Puzzle } | { ok: false; reason: string } {
  const bad = draftProblem(d);
  if (bad) return { ok: false, reason: bad };
  const r = findPar(d);
  if (!r) return { ok: false, reason: `No machine of up to ${MAX_SEARCH} blocks reaches ${d.target}.` };
  if (r.par > d.limit) return { ok: false, reason: `It needs ${r.par} blocks but you allow ${d.limit} coins.` };
  return {
    ok: true,
    puzzle: { day: CUSTOM_BASE + id, name: d.name.trim(), source: d.source, target: d.target, limit: d.limit, par: r.par, blocks: d.blocks, recipe: r.recipe },
  };
}

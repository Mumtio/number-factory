/*
 * Builds src/shared/daily.json: one order per day, each with a proven par.
 *
 * For every candidate shelf it tries every machine of up to four blocks:
 * every mix of block types and every way to wire their dots. The cheapest
 * machine that serves a number is that number's par. A target is then picked
 * to match the weekday's difficulty.
 *
 * Run: node --experimental-strip-types tools/gen-puzzles.ts [days]
 */
import { writeFileSync } from 'node:fs';
import { blockDef, isCheck, MAX_MOVES, MAX_VALUE, type Puzzle } from '../src/shared/engine.ts';
import { solveShelf, type Found } from '../src/shared/solver.ts';

const DAYS = Number(process.argv[2] ?? 400);
const EPOCH = Date.UTC(2026, 11, 1); // Order #1 is 1 December 2026

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type R = ReturnType<typeof rng>;
const pick = <T>(r: R, a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
function shuffle<T>(r: R, a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

function solve(shelf: string[], source: number, maxK: number): Map<number, Found> {
  return solveShelf(shelf, shelf.map(blockDef), source, maxK, { moves: MAX_MOVES, value: MAX_VALUE });
}

const DISHES = ['Ramen', 'Udon', 'Soba', 'Pho', 'Lo Mein', 'Laksa', 'Chow Fun', 'Somen', 'Pad See Ew', 'Japchae', 'Dan Dan', 'Spaghetti', 'Noodle Soup', 'Yakisoba', 'Glass Noodles', 'Ramen Burger', 'Mac Bowl', 'Cold Noodles'];
const MOODS = ['Sleepy', 'Spicy', 'Midnight', 'Rainy Day', 'Sunday', 'Lucky', 'Grandma’s', 'Extra Crispy', 'Tiny', 'Big Slurp', 'Moonlight', 'Picnic', 'Fizzy', 'Cozy', 'Garden', 'Birthday', 'Late Shift', 'Velvet', 'Bubbly', 'Snowy', 'Sunny Side', 'Purring'];

// Monday is easiest, the weekend is the Chef's Special.
const TIERS: Record<number, { par: number; check: boolean; size: number; special: number }> = {
  1: { par: 2, check: false, size: 3, special: 0 },
  2: { par: 3, check: false, size: 3, special: 0.3 },
  3: { par: 3, check: false, size: 4, special: 0.6 },
  4: { par: 3, check: true, size: 4, special: 0.2 },
  5: { par: 4, check: false, size: 4, special: 0.5 },
  6: { par: 4, check: true, size: 4, special: 0.3 },
  0: { par: 4, check: true, size: 5, special: 0.5 },
};

const TIPS: Record<string, string> = {
  check: 'A pink check sends the number out of its green dot when the test is true and its red dot when it is not. Wire a dot back to an earlier block to make a loop.',
  sq: 'Squaring grows a number much faster than doubling.',
  flip: 'FLIP reverses the digits, so 12 becomes 21.',
  div: 'Division rounds down, so 7 halved is 3.',
  root: 'ROOT takes the square root and rounds down, so 50 becomes 7.',
  plain: 'Each block costs one coin. Serve the order with as few coins as you can.',
};

function makeShelf(r: R, tier: (typeof TIERS)[number]): string[] {
  const s = new Set<string>();
  s.add(pick(r, ['mul2', 'mul2', 'mul3']));
  s.add('add' + pick(r, [1, 2, 3, 3, 4, 5, 7]));
  if (r() < 0.75) s.add('sub' + pick(r, [1, 1, 2, 3]));
  if (r() < tier.special) s.add(pick(r, ['sq', 'sq', 'cube', 'flip', 'root', 'dsum', 'div2', 'div3', 'mod' + pick(r, [3, 5, 7, 10]), 'app' + pick(r, [1, 2, 5, 7])]));
  if (tier.check) s.add(r() < 0.15 ? 'even' : r() < 0.2 ? 'lt' + pick(r, [5, 10, 20]) : 'gt' + pick(r, [10, 12, 15, 20, 20, 25, 30, 40, 50]));
  while (s.size < tier.size) s.add(pick(r, ['add' + pick(r, [1, 2, 4, 5, 6, 8, 9]), 'sub' + pick(r, [2, 3, 4, 5]), 'mul' + pick(r, [2, 3]), 'div' + pick(r, [2, 3])]));
  return shuffle(r, [...s]).slice(0, Math.max(tier.size, s.size));
}

function makeDay(day: number): Puzzle {
  const date = new Date(EPOCH + (day - 1) * 86400000);
  const wd = date.getUTCDay();
  const tier = TIERS[wd]!;
  const r = rng(day * 7919 + 17);
  for (let attempt = 0; attempt < 400; attempt++) {
    const shelf = makeShelf(r, tier);
    if (tier.check && !shelf.some(isCheck)) continue;
    const source = pick(r, tier.check ? [1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const found = solve(shelf, source, tier.par);
    const lo = tier.par === 2 ? 6 : 10;
    const hi = tier.check ? 999 : 400;
    let cands = [...found.entries()].filter(([v, f]) => f.k === tier.par && v >= lo && v <= hi && (!tier.check || !f.noCheck) && new Set(f.types).size >= Math.min(f.k, 3) && v !== source);
    if (cands.length === 0) continue;
    // Easier days want a few routes in; harder days want a single clever one.
    cands.sort((x, y) => x[1].count - y[1].count);
    if (tier.par <= 2) cands = cands.slice(Math.floor(cands.length / 2));
    else cands = cands.slice(0, Math.max(1, Math.ceil(cands.length / 4)));
    const [target, f] = pick(r, cands);
    const used = new Set(f.types);
    const tip = f.types.some(isCheck) ? TIPS.check : used.has('sq') ? TIPS.sq : used.has('flip') ? TIPS.flip : used.has('root') ? TIPS.root : [...used].some((t) => t.startsWith('div')) ? TIPS.div : TIPS.plain;
    return {
      day,
      name: pick(r, MOODS) + ' ' + pick(r, DISHES),
      source,
      target,
      limit: tier.par + (tier.check ? 2 : 1),
      par: tier.par,
      blocks: shelf,
      recipe: f.types,
      intro: tip,
      tier: wd === 0 ? 7 : wd,
    };
  }
  throw new Error('No puzzle for day ' + day);
}

const out: Puzzle[] = [];
const t0 = Date.now();
for (let d = 1; d <= DAYS; d++) {
  out.push(makeDay(d));
  if (d % 25 === 0) console.log('day', d, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
writeFileSync(new URL('../src/server/data/daily.json', import.meta.url), JSON.stringify(out));
console.log('wrote', out.length, 'orders');
for (const p of out.slice(0, 14)) console.log(p.day, p.name, p.source + '->' + p.target, 'par', p.par, p.blocks.join(','), '| recipe', p.recipe?.join(','));

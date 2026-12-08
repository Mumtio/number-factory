/*
 * Exhaustive machine search. For a pantry and a starting number it tries every
 * machine of up to maxK blocks: every mix of block types and every way to wire
 * their dots. The cheapest machine that serves a number is that number's par.
 * Shared by the offline order generator and the level builder (client and server).
 * Type-only imports keep this file runnable under node --experimental-strip-types.
 */
import type { BlockDef } from './engine';

export type Found = { k: number; count: number; types: string[]; noCheck: boolean };
export type Limits = { moves: number; value: number };

export function solveShelf(shelf: string[], defs: BlockDef[], source: number, maxK: number, lim: Limits, stopAt?: number): Map<number, Found> {
  const outsOf = defs.map((d) => d.outs.length);
  const found = new Map<number, Found>();
  const types: number[] = [];
  const portBase: number[] = [];

  function run(k: number, a: Int8Array): number | null {
    let portIdx = 0;
    let v = source;
    for (let m = 0; m < lim.moves; m++) {
      const to = a[portIdx] ?? 0;
      if (to === k) return v;
      const d = defs[types[to] ?? 0];
      if (!d) return null;
      const r = d.apply(v);
      v = r.v;
      if (v > lim.value || v < -lim.value) return null;
      portIdx = (portBase[to] ?? 0) + (r.port === 'no' ? 1 : 0);
    }
    return null;
  }

  for (let k = 1; k <= maxK; k++) {
    const combo = new Array<number>(k).fill(0);
    for (;;) {
      types.length = 0;
      types.push(...combo);
      const checks = combo.filter((t) => outsOf[t] === 2).length;
      if (checks <= 2) {
        let ports = 1;
        portBase.length = 0;
        for (let i = 0; i < k; i++) {
          portBase.push(ports);
          ports += outsOf[types[i] ?? 0] ?? 1;
        }
        const a = new Int8Array(ports);
        const hasCheck = checks > 0;
        for (;;) {
          const v = run(k, a);
          if (v !== null && v !== source) {
            const f = found.get(v);
            if (!f) found.set(v, { k, count: 1, types: types.map((t) => shelf[t] ?? ''), noCheck: !hasCheck });
            else if (f.k === k) {
              f.count++;
              if (!hasCheck) f.noCheck = true;
            }
          }
          let i = 0;
          while (i < ports && a[i] === k) a[i++] = 0;
          if (i === ports) break;
          a[i] = (a[i] ?? 0) + 1;
        }
      }
      let i = k - 1;
      while (i >= 0 && combo[i] === shelf.length - 1) i--;
      if (i < 0) break;
      combo[i] = (combo[i] ?? 0) + 1;
      for (let j = i + 1; j < k; j++) combo[j] = combo[i] ?? 0;
    }
    // A level builder only needs the cheapest machine for one target.
    if (stopAt !== undefined && found.get(stopAt)?.k === k) break;
  }
  return found;
}

import type { LevelDraft } from '../../shared/levels';

/** Starter levels the mod menu posts once, so Browse and Random have something to serve. */
export const SEED_LEVELS: LevelDraft[] = [
  {
    name: 'Double back',
    source: 3,
    target: 14,
    blocks: ['add1', 'mul2', 'sub1'],
    limit: 5,
  },
  {
    name: 'Square meal',
    source: 4,
    target: 50,
    blocks: ['sq', 'add1', 'mul2', 'sub2'],
    limit: 5,
  },
  {
    name: 'Flip the order',
    source: 12,
    target: 42,
    blocks: ['flip', 'add3', 'mul2'],
    limit: 5,
  },
  {
    name: 'Tiny root',
    source: 81,
    target: 4,
    blocks: ['root', 'sub3', 'div2'],
    limit: 5,
  },
  {
    name: 'Sum of its parts',
    source: 99,
    target: 39,
    blocks: ['dsum', 'mul2', 'sq', 'add3'],
    limit: 6,
  },
  {
    name: 'Stick a digit on',
    source: 7,
    target: 151,
    blocks: ['app5', 'mul2', 'add1', 'sq'],
    limit: 6,
  },
  {
    name: 'Leftovers',
    source: 50,
    target: 9,
    blocks: ['mod7', 'sq', 'add2', 'div2'],
    limit: 6,
  },
  {
    name: 'Cube club',
    source: 2,
    target: 30,
    blocks: ['cube', 'sub2', 'add3', 'div2'],
    limit: 6,
  },
  {
    name: 'Count to twenty',
    source: 1,
    target: 20,
    blocks: ['add3', 'gt15', 'mul2'],
    limit: 6,
  },
  {
    name: 'Even it out',
    source: 9,
    target: 2,
    blocks: ['even', 'div2', 'sub1'],
    limit: 7,
  },
];

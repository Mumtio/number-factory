import type { Graph, Puzzle } from './engine';

/**
 * How a lesson coaches the player.
 * build: pulse the next thing to touch until the machine is wired.
 * cut: first ask the player to tap the preset wire, then coach the build.
 * loop: walk through a loop, one wire at a time.
 */
export type Guide = 'build' | 'cut' | 'loop' | null;

export type Lesson = Puzzle & {
  /** One short line shown when the lesson starts. */
  tip: string;
  guide: Guide;
  /** A machine already on the mat when the lesson starts. */
  preset?: Graph;
};

/** The practice kitchen: a guided tour, one idea per lesson, then a full run. */
export const PRACTICE: Lesson[] = [
  { day: -1, name: 'Wire it', source: 2, target: 4, limit: 2, par: 1, blocks: ['mul2'],
    tip: 'Make 4.', guide: 'build' },
  { day: -2, name: 'Snip!', source: 3, target: 6, limit: 2, par: 1, blocks: ['mul2'],
    tip: 'Wrong wire! Tap it to cut it.', guide: 'cut',
    preset: { nodes: [], wires: [{ from: { n: 'src', p: 'out' }, to: 'out' }] } },
  { day: -3, name: 'Loop', source: 1, target: 32, limit: 3, par: 2, blocks: ['mul2', 'gt20'],
    tip: 'Build a loop.', guide: 'loop' },
  { day: -4, name: 'Your turn', source: 2, target: 14, limit: 4, par: 3, blocks: ['mul2', 'add3', 'sub1'],
    tip: 'Your turn. Fewest blocks wins!', guide: null },
];

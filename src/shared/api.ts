import type { Graph, Puzzle } from './engine';

export type PublicPuzzle = Omit<Puzzle, 'recipe'>;

export type MyDay = {
  cost: number;
  steps: number;
  stars: number;
  hinted: boolean;
  /** Time from opening the order to serving it. */
  ms?: number;
  graph?: Graph;
  /** Blocks the number passed through, in order: the recipe. */
  path?: string[];
};

export type Me = {
  username: string | null;
  streak: number;
  bestStreak: number;
  solved: number;
  /** Today's result on this post's order, if any. */
  today: MyDay | null;
  hint: string[] | null;
};

export type Stats = {
  /** People who opened this order. */
  cooks: number;
  /** People who served it. */
  served: number;
  /** How many served it at each cost. Index = coins spent. */
  hist: number[];
  /** How many needed a hint. */
  hinted: number;
};

/** One leaderboard row. Ranked by coins, then hints, then time. */
export type Chef = { name: string; cost: number; ms: number; hinted: boolean };

/** The score a challenge post asks you to beat. */
export type Rival = { name: string; cost: number; ms: number };

export type InitResponse = {
  type: 'init';
  puzzle: PublicPuzzle;
  /** Order number of today (UTC), to tell an old order from today's. */
  todayDay: number;
  dateLabel: string;
  /** Milliseconds until the next order. */
  nextIn: number;
  me: Me;
  stats: Stats;
  /** Set on challenge posts. */
  rival: Rival | null;
  /** Set on player-made levels. */
  author: string | null;
};

export type SubmitRequest = { graph: Graph; path: string[] };

export type SubmitResponse = {
  type: 'submit';
  result: MyDay;
  improved: boolean;
  firstSolve: boolean;
  rank: number;
  me: Me;
  stats: Stats;
  top: Chef[];
};

export type BoardResponse = { type: 'board'; top: Chef[]; rank: number | null; stats: Stats };

export type HintResponse = { type: 'hint'; recipe: string[] };

/** One playable post, as the hub and the "play another" button list it. */
export type LevelCard = {
  day: number;
  name: string;
  source: number;
  target: number;
  par: number;
  level: 'easy' | 'medium' | 'hard';
  /** Set on player-made levels; null on daily orders. */
  author: string | null;
  plays: number;
  played: boolean;
  url: string;
};

export type HubResponse = {
  type: 'hub';
  dateLabel: string;
  /** Today's daily order, once its post is up. */
  today: LevelCard | null;
  /** The most played player-made levels. */
  featured: LevelCard[];
  /** Every playable post, newest first. */
  levels: LevelCard[];
};

export type ActionResponse ={ ok: boolean; message: string; url?: string };

export type ErrorResponse = { status: 'error'; message: string };

import { context } from '@devvit/web/server';
import type { LevelCard } from '../../shared/api';
import type { Puzzle } from '../../shared/engine';
import { CUSTOM_BASE } from '../../shared/levels';
import { puzzleFor } from './days';
import { dailyPosts, getLevel, hasServed, levelPosts, playsOf } from './store';

/** Most posts of each kind the catalog reads. */
const MAX_EACH = 60;

export function postUrl(postId: string): string {
  return `https://www.reddit.com/r/${context.subredditName ?? ''}/comments/${postId.replace(/^t3_/, '')}/`;
}

function levelOf(p: Puzzle, custom: boolean): LevelCard['level'] {
  if (!custom && p.tier !== undefined) return p.tier <= 2 ? 'easy' : p.tier <= 4 ? 'medium' : 'hard';
  return p.par <= 2 ? 'easy' : p.par <= 3 ? 'medium' : 'hard';
}

async function card(p: Puzzle, author: string | null, postId: string, user: string | null): Promise<LevelCard> {
  const [plays, played] = await Promise.all([playsOf(p.day), hasServed(p.day, user)]);
  return {
    day: p.day,
    name: p.name,
    source: p.source,
    target: p.target,
    par: p.par,
    level: levelOf(p, author !== null),
    author,
    plays,
    played,
    url: postUrl(postId),
  };
}

/** Every playable post (daily orders and player levels), newest first. */
export async function catalog(user: string | null): Promise<LevelCard[]> {
  const [daily, custom] = await Promise.all([dailyPosts(), levelPosts()]);
  const days = [...daily.keys()].sort((a, b) => b - a).slice(0, MAX_EACH);
  const ids = [...custom.keys()].sort((a, b) => b - a).slice(0, MAX_EACH);
  const dailyCards = days.map((d) => card(puzzleFor(d), null, daily.get(d) ?? '', user));
  const customCards = ids.map(async (id) => {
    const L = await getLevel(id);
    return L ? card(L.puzzle, L.author, custom.get(id) ?? '', user) : null;
  });
  const [a, b] = await Promise.all([Promise.all(dailyCards), Promise.all(customCards)]);
  const levels = b.filter((c): c is LevelCard => c !== null);
  // Newest player levels first, then daily orders from today back.
  return [...levels, ...a];
}

export const isCustom = (c: LevelCard) => c.day >= CUSTOM_BASE;

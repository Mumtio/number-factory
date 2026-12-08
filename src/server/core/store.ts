import { redis } from '@devvit/web/server';
import type { Chef, Me, MyDay, Stats } from '../../shared/api';
import type { Puzzle } from '../../shared/engine';

/*
 * Redis layout, all per order number d:
 *   d:{d}:cooks     hash  username -> 1        (who opened it)
 *   d:{d}:lb        zset  username -> cost*1e9 + hint*5e8 + ms   (coins, then hints, then time)
 *   d:{d}:t0:{user} string  ms timestamp the player opened the kitchen
 *   lvl:{id}        string  JSON { puzzle, author }   (player-made levels)
 *   lvl:n           string  last level id
 *   lvmade:{d}      hash    username -> levels made that day
 *   d:{d}:hist      hash  cost -> count        (first serve only)
 *   d:{d}:hinted    hash  username -> 1
 *   d:{d}:me:{user} string JSON MyDay          (best result)
 *   u:{user}        hash  streak, best, last, solved
 *   posts           hash  d -> postId
 *   lvlposts        hash  level id -> postId    (player-made level posts)
 *   meta            hash  hub -> postId         (the pinned community hub)
 */
const k = {
  cooks: (d: number) => `d:${d}:cooks`,
  board: (d: number) => `d:${d}:lb`,
  t0: (d: number, u: string) => `d:${d}:t0:${u}`,
  lvl: (id: number) => `lvl:${id}`,
  lvlN: 'lvl:n',
  made: (d: number) => `lvmade:${d}`,
  hist: (d: number) => `d:${d}:hist`,
  hinted: (d: number) => `d:${d}:hinted`,
  mine: (d: number, u: string) => `d:${d}:me:${u}`,
  user: (u: string) => `u:${u}`,
  posts: 'posts',
  lvlPosts: 'lvlposts',
  meta: 'meta',
};

/** Longest time the board tells apart: about five days. */
export const MAX_MS = 4.99e8;
const clampMs = (ms: number | undefined) => Math.min(Math.max(0, Math.round(ms ?? MAX_MS)), MAX_MS);
export const scoreOf = (r: MyDay) => r.cost * 1e9 + (r.hinted ? 5e8 : 0) + clampMs(r.ms);

function parseScore(name: string, s: number): Chef {
  const cost = Math.floor(s / 1e9);
  const rest = s - cost * 1e9;
  return { name, cost, hinted: rest >= 5e8, ms: rest % 5e8 };
}

/** Starts the player's clock each time they open the kitchen. */
export async function startClock(d: number, user: string): Promise<void> {
  await redis.set(k.t0(d, user), String(Date.now()), { expiration: new Date(Date.now() + 7 * 86400000) });
}

export async function elapsed(d: number, user: string): Promise<number | undefined> {
  const t = Number(await redis.get(k.t0(d, user)));
  return t > 0 ? Date.now() - t : undefined;
}

export type StoredLevel = { puzzle: Puzzle; author: string };

export async function newLevelId(): Promise<number> {
  return redis.incrBy(k.lvlN, 1);
}

export async function saveLevel(id: number, lvl: StoredLevel): Promise<void> {
  await redis.set(k.lvl(id), JSON.stringify(lvl));
}

export async function getLevel(id: number): Promise<StoredLevel | null> {
  const raw = await redis.get(k.lvl(id));
  if (!raw) return null;
  try {
    const v: StoredLevel = JSON.parse(raw);
    return v;
  } catch {
    return null;
  }
}

/** Counts a level made today and says whether the daily allowance is spent. */
export async function spendLevelAllowance(today: number, user: string, max: number): Promise<boolean> {
  const n = await redis.hIncrBy(k.made(today), user, 1);
  return n <= max;
}

export async function markCook(d: number, user: string): Promise<void> {
  await redis.hSetNX(k.cooks(d), user, '1');
}

export async function getStats(p: Puzzle): Promise<Stats> {
  const [cooks, served, histRaw, hinted] = await Promise.all([
    redis.hLen(k.cooks(p.day)),
    redis.zCard(k.board(p.day)),
    redis.hGetAll(k.hist(p.day)),
    redis.hLen(k.hinted(p.day)),
  ]);
  const hist: number[] = [];
  for (let c = 0; c <= p.limit; c++) hist.push(Number(histRaw[String(c)] ?? 0));
  return { cooks: Math.max(cooks, served), served, hist, hinted };
}

export async function getMine(d: number, user: string): Promise<MyDay | null> {
  const raw = await redis.get(k.mine(d, user));
  if (!raw) return null;
  try {
    const v: MyDay = JSON.parse(raw);
    return v;
  } catch {
    return null;
  }
}

export async function getMe(d: number, user: string | null, hint: string[] | null): Promise<Me> {
  if (!user) return { username: null, streak: 0, bestStreak: 0, solved: 0, today: null, hint: null };
  const [u, today] = await Promise.all([redis.hGetAll(k.user(user)), getMine(d, user)]);
  return {
    username: user,
    streak: Number(u.streak ?? 0),
    bestStreak: Number(u.best ?? 0),
    solved: Number(u.solved ?? 0),
    today,
    hint,
  };
}

/** Ties a hint to the exact order, so a regenerated order under the same number starts clean. */
const hintSig = (p: Puzzle) => `${p.source}>${p.target}:${p.blocks.join(',')}`;

export async function hasHinted(p: Puzzle, user: string): Promise<boolean> {
  return (await redis.hGet(k.hinted(p.day), user)) === hintSig(p);
}

export async function markHinted(p: Puzzle, user: string): Promise<void> {
  await redis.hSet(k.hinted(p.day), { [user]: hintSig(p) });
}

/**
 * Records a served order. The streak only grows on today's order;
 * replays of old orders still count toward the board of that order.
 */
export async function recordServe(
  p: Puzzle,
  user: string,
  result: MyDay,
  todayDay: number
): Promise<{ improved: boolean; firstSolve: boolean; rank: number }> {
  const d = p.day;
  const prev = await getMine(d, user);
  const firstSolve = !prev;
  const improved = !prev || scoreOf(result) < scoreOf(prev);
  if (improved) {
    await redis.set(k.mine(d, user), JSON.stringify(result));
    await redis.zAdd(k.board(d), { member: user, score: scoreOf(result) });
  }
  if (firstSolve) {
    await redis.hIncrBy(k.hist(d), String(result.cost), 1);
    await redis.hIncrBy(k.user(user), 'solved', 1);
    if (d === todayDay) {
      const u = await redis.hGetAll(k.user(user));
      const last = Number(u.last ?? 0);
      const streak = last === d - 1 ? Number(u.streak ?? 0) + 1 : last === d ? Number(u.streak ?? 1) : 1;
      const best = Math.max(streak, Number(u.best ?? 0));
      await redis.hSet(k.user(user), { streak: String(streak), best: String(best), last: String(d) });
    }
  }
  const rank = (await redis.zRank(k.board(d), user)) ?? 0;
  return { improved, firstSolve, rank: rank + 1 };
}

/** A streak shows as broken once a whole day has passed without a serve. */
export async function liveStreak(user: string, todayDay: number): Promise<void> {
  const u = await redis.hGetAll(k.user(user));
  const last = Number(u.last ?? 0);
  if (last && last < todayDay - 1 && u.streak !== '0') await redis.hSet(k.user(user), { streak: '0' });
}

export async function topChefs(d: number, n = 10): Promise<Chef[]> {
  const rows = await redis.zRange(k.board(d), 0, n - 1, { by: 'rank' });
  return rows.map((r) => parseScore(r.member, r.score));
}

export async function rankOf(d: number, user: string | null): Promise<number | null> {
  if (!user) return null;
  const r = await redis.zRank(k.board(d), user);
  return r === undefined ? null : r + 1;
}

export async function postFor(d: number): Promise<string | undefined> {
  return redis.hGet(k.posts, String(d));
}

export async function claimPost(d: number): Promise<boolean> {
  return (await redis.hSetNX(k.posts, String(d), 'pending')) === 1;
}

export async function savePost(d: number, postId: string): Promise<void> {
  await redis.hSet(k.posts, { [String(d)]: postId });
}

export async function releasePost(d: number): Promise<void> {
  await redis.hDel(k.posts, [String(d)]);
}

/** Daily order posts: order number -> post id. Skips a post still being made. */
export async function dailyPosts(): Promise<Map<number, string>> {
  const all = await redis.hGetAll(k.posts);
  const out = new Map<number, string>();
  for (const [d, id] of Object.entries(all)) if (id !== 'pending' && Number(d) >= 1) out.set(Number(d), id);
  return out;
}

export async function saveLevelPost(id: number, postId: string): Promise<void> {
  await redis.hSet(k.lvlPosts, { [String(id)]: postId });
}

/** Player-made level posts: level id -> post id. */
export async function levelPosts(): Promise<Map<number, string>> {
  const all = await redis.hGetAll(k.lvlPosts);
  const out = new Map<number, string>();
  for (const [id, postId] of Object.entries(all)) if (Number(id) >= 1) out.set(Number(id), postId);
  return out;
}

/** Whether the player has served this order. */
export async function hasServed(d: number, user: string | null): Promise<boolean> {
  if (!user) return false;
  return (await redis.zScore(k.board(d), user)) !== undefined;
}

export async function playsOf(d: number): Promise<number> {
  const [cooks, served] = await Promise.all([redis.hLen(k.cooks(d)), redis.zCard(k.board(d))]);
  return Math.max(cooks, served);
}

export async function hubPost(): Promise<string | undefined> {
  return redis.hGet(k.meta, 'hub');
}

export async function saveHubPost(postId: string): Promise<void> {
  await redis.hSet(k.meta, { hub: postId });
}

/** Claims the one-time starter level seeding. False when it already ran. */
export async function claimSeed(): Promise<boolean> {
  return (await redis.hSetNX(k.meta, 'seeded', '1')) === 1;
}

export async function releaseSeed(): Promise<void> {
  await redis.hDel(k.meta, ['seeded']);
}

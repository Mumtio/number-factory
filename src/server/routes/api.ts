import { Hono } from 'hono';
import type { Context } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  ActionResponse,
  BoardResponse,
  ErrorResponse,
  HintResponse,
  HubResponse,
  InitResponse,
  MyDay,
  Rival,
  SubmitRequest,
  SubmitResponse,
} from '../../shared/api';
import { blockDef, stars, verify, type Puzzle } from '../../shared/engine';
import { clock } from '../../shared/time';
import { buildLevel, CUSTOM_BASE, type LevelDraft } from '../../shared/levels';
import { dateLabel, msUntilNext, puzzleFor, todayNumber } from '../core/days';
import { catalog, isCustom } from '../core/catalog';
import {
  elapsed,
  getLevel,
  getMe,
  getMine,
  newLevelId,
  saveLevel,
  saveLevelPost,
  spendLevelAllowance,
  startClock,
  getStats,
  hasHinted,
  liveStreak,
  markCook,
  markHinted,
  rankOf,
  recordServe,
  topChefs,
} from '../core/store';

export const api = new Hono();

const fail = (c: Context, message: string, code: 400 | 401 | 500 = 400) =>
  c.json<ErrorResponse>({ status: 'error', message }, code);

type Origin = { p: Puzzle; rival: Rival | null; author: string | null };

function parseRival(v: unknown): Rival | null {
  if (typeof v !== 'object' || v === null || !('name' in v) || !('cost' in v) || !('ms' in v)) return null;
  const { name, cost, ms } = v;
  return typeof name === 'string' && typeof cost === 'number' && typeof ms === 'number' ? { name, cost, ms } : null;
}

/** The order this post serves: a player-made level, the day set when the post was made, or today's order. */
async function postOrigin(): Promise<Origin> {
  const pd = context.postData;
  const rival = parseRival(pd?.vs);
  const lvl = pd?.lvl;
  if (typeof lvl === 'number' && lvl >= 1) {
    const L = await getLevel(lvl);
    if (L) return { p: L.puzzle, rival, author: L.author };
  }
  const raw = pd?.day;
  const day = typeof raw === 'number' && raw >= 1 && raw < CUSTOM_BASE ? raw : todayNumber();
  return { p: puzzleFor(day), rival, author: null };
}

async function postPuzzle(): Promise<Puzzle> {
  return (await postOrigin()).p;
}


function publicPuzzle(p: Puzzle) {
  return {
    day: p.day,
    name: p.name,
    source: p.source,
    target: p.target,
    limit: p.limit,
    par: p.par,
    blocks: p.blocks,
    intro: p.intro,
    tier: p.tier,
  };
}

api.get('/init', async (c) => {
  try {
    const { p, rival, author } = await postOrigin();
    const today = todayNumber();
    const user = (await reddit.getCurrentUsername()) ?? null;
    if (user) {
      await Promise.all([markCook(p.day, user), liveStreak(user, today)]);
    }
    const hinted = user ? await hasHinted(p, user) : false;
    const [me, stats] = await Promise.all([getMe(p.day, user, hinted ? (p.recipe ?? null) : null), getStats(p)]);
    return c.json<InitResponse>({
      type: 'init',
      puzzle: publicPuzzle(p),
      todayDay: today,
      dateLabel: dateLabel(p.day),
      nextIn: msUntilNext(),
      me,
      stats,
      rival,
      author,
    });
  } catch (e) {
    console.error('init failed', e);
    return fail(c, 'Could not open the kitchen.', 500);
  }
});

/** Starts the player's clock: the client calls this on their first touch of the kitchen. */
api.post('/start', async (c) => {
  const user = await reddit.getCurrentUsername();
  if (!user) return fail(c, 'Log in to be timed.', 401);
  const p = await postPuzzle();
  await startClock(p.day, user);
  return c.json<ActionResponse>({ ok: true, message: 'Clock started.' });
});

api.post('/hint', async (c) => {
  const user = await reddit.getCurrentUsername();
  if (!user) return fail(c, 'Log in to get a hint.', 401);
  const p = await postPuzzle();
  await markHinted(p, user);
  return c.json<HintResponse>({ type: 'hint', recipe: p.recipe ?? [] });
});

api.post('/submit', async (c) => {
  const user = await reddit.getCurrentUsername();
  if (!user) return fail(c, 'Log in to save your bowl.', 401);
  const p = await postPuzzle();
  let body: SubmitRequest;
  try {
    body = await c.req.json<SubmitRequest>();
  } catch {
    return fail(c, 'Bad request');
  }
  const v = verify(p, body.graph);
  if (!v.ok) return fail(c, 'That machine does not serve the order (' + v.reason + ').');
  const hinted = await hasHinted(p, user);
  const path = Array.isArray(body.path) ? body.path.filter((t) => p.blocks.includes(t)).slice(0, 48) : [];
  const ms = await elapsed(p.day, user);
  const result: MyDay = { cost: v.cost, steps: v.steps, stars: stars(v.cost, p.par), hinted, graph: body.graph, path };
  if (ms !== undefined) result.ms = ms;
  const today = todayNumber();
  const rec = await recordServe(p, user, result, today);
  const [me, stats, top] = await Promise.all([getMe(p.day, user, null), getStats(p), topChefs(p.day)]);
  return c.json<SubmitResponse>({ type: 'submit', result, improved: rec.improved, firstSolve: rec.firstSolve, rank: rec.rank, me, stats, top });
});

api.get('/board', async (c) => {
  const p = await postPuzzle();
  const user = (await reddit.getCurrentUsername()) ?? null;
  const [top, rank, stats] = await Promise.all([topChefs(p.day), rankOf(p.day, user), getStats(p)]);
  return c.json<BoardResponse>({ type: 'board', top, rank, stats });
});

function recipeText(path: string[]): string {
  return path.length ? path.map((t) => blockDef(t).label).join(' → ') : '';
}

/** Posts the player's result card as a comment, as them. Only ever called from their button press. */
api.post('/share', async (c) => {
  const user = await reddit.getCurrentUsername();
  const postId = context.postId;
  if (!user || !postId) return fail(c, 'Log in to share.', 401);
  const { p, author } = await postOrigin();
  const mine = await getMine(p.day, user);
  if (!mine) return fail(c, 'Serve the order first.');
  const me = await getMe(p.day, user, null);
  const bowl = `${mine.stars}/3 bowls`;
  const lines = [
    author ? `Number Factory · "${p.name}" by u/${author} · ${bowl}` : `Number Factory · Order #${p.day} · ${bowl}`,
    '',
    `Turned ${p.source} into ${p.target} with ${mine.cost} block${mine.cost === 1 ? '' : 's'} (par ${p.par})${mine.ms !== undefined ? ` in ${clock(mine.ms)}` : ''}${mine.hinted ? ', with a hint' : ''}.`,
  ];
  if (me.streak > 1) lines.push('', `${me.streak}-day streak`);
  const r = recipeText(mine.path ?? []);
  if (r) lines.push('', `My recipe: >!${r}!<`);
  try {
    await reddit.submitComment({ id: postId, text: lines.join('\n'), runAs: 'USER' });
    return c.json<ActionResponse>({ ok: true, message: 'Posted to the comments.' });
  } catch (e) {
    console.error('share failed', e);
    return c.json<ActionResponse>({ ok: false, message: 'Could not post the comment.' });
  }
});

/** Sets a chef flair showing the streak. Only from the player's button press. */
api.post('/flair', async (c) => {
  const user = await reddit.getCurrentUsername();
  const sub = context.subredditName;
  if (!user || !sub) return fail(c, 'Log in first.', 401);
  const p = await postPuzzle();
  const me = await getMe(p.day, user, null);
  const text = me.streak > 1 ? `Chef · ${me.streak}-day streak` : `Chef · ${me.solved} order${me.solved === 1 ? '' : 's'} served`;
  try {
    await reddit.setUserFlair({ subredditName: sub, username: user, text, backgroundColor: '#ffc2da', textColor: 'dark' });
    return c.json<ActionResponse>({ ok: true, message: 'Flair on: ' + text });
  } catch (e) {
    console.error('flair failed', e);
    return c.json<ActionResponse>({ ok: false, message: 'Flair is switched off in this community.' });
  }
});

api.post('/subscribe', async (c) => {
  try {
    await reddit.subscribeToCurrentSubreddit();
    return c.json<ActionResponse>({ ok: true, message: 'Joined. See you at tomorrow’s order.' });
  } catch (e) {
    console.error('subscribe failed', e);
    return c.json<ActionResponse>({ ok: false, message: 'Could not join right now.' });
  }
});

const permalink = (url: string) => (url.startsWith('http') ? url : 'https://www.reddit.com' + url);

/** Posts a challenge as the player: everyone who opens it plays the same order and sees the score to beat. */
api.post('/challenge', async (c) => {
  const user = await reddit.getCurrentUsername();
  const sub = context.subredditName;
  if (!user || !sub) return fail(c, 'Log in to challenge.', 401);
  const { p, author } = await postOrigin();
  const mine = await getMine(p.day, user);
  if (!mine) return fail(c, 'Serve the order first.');
  const ms = mine.ms ?? 0;
  const what = author ? `"${p.name}"` : `order #${p.day}`;
  const title = `u/${user} turned ${p.source} into ${p.target} with ${mine.cost} block${mine.cost === 1 ? '' : 's'} in ${clock(ms)}. Can you beat it?`;
  const vs = { name: user, cost: mine.cost, ms };
  try {
    const post = await reddit.submitCustomPost({
      runAs: 'USER',
      subredditName: sub,
      title,
      userGeneratedContent: { text: title },
      postData: p.day >= CUSTOM_BASE ? { lvl: p.day - CUSTOM_BASE, vs } : { day: p.day, vs },
      textFallback: { text: `${title} Play ${what} of Number Factory on new Reddit or the app.` },
    });
    return c.json<ActionResponse>({ ok: true, message: 'Challenge posted.', url: permalink(post.permalink) });
  } catch (e) {
    console.error('challenge failed', e);
    return c.json<ActionResponse>({ ok: false, message: 'Could not post the challenge.' });
  }
});

const MAX_LEVELS_PER_DAY = 5;

function parseDraft(v: unknown): LevelDraft | null {
  if (typeof v !== 'object' || v === null) return null;
  if (!('name' in v) || !('source' in v) || !('target' in v) || !('blocks' in v) || !('limit' in v)) return null;
  const { name, source, target, blocks, limit } = v;
  if (typeof name !== 'string' || typeof source !== 'number' || typeof target !== 'number' || typeof limit !== 'number') return null;
  if (!Array.isArray(blocks)) return null;
  const list: string[] = [];
  for (const b of blocks) if (typeof b === 'string') list.push(b);
  return { name, source, target, limit, blocks: list };
}

/** Publishes a player-made level as its own post, made by the player. The server proves its par again. */
api.post('/level', async (c) => {
  const user = await reddit.getCurrentUsername();
  const sub = context.subredditName;
  if (!user || !sub) return fail(c, 'Log in to publish a level.', 401);
  let draft: LevelDraft | null;
  try {
    draft = parseDraft(await c.req.json());
  } catch {
    draft = null;
  }
  if (!draft) return fail(c, 'Bad level.');
  const check = buildLevel(draft, 0);
  if (!check.ok) return fail(c, check.reason);
  if (!(await spendLevelAllowance(todayNumber(), user, MAX_LEVELS_PER_DAY))) return fail(c, `That is ${MAX_LEVELS_PER_DAY} levels today. Come back tomorrow.`);
  const id = await newLevelId();
  const built = buildLevel(draft, id);
  if (!built.ok) return fail(c, built.reason);
  const p = built.puzzle;
  await saveLevel(id, { puzzle: p, author: user });
  const title = `New level by u/${user}: "${p.name}". Turn ${p.source} into ${p.target}.`;
  try {
    const post = await reddit.submitCustomPost({
      runAs: 'USER',
      subredditName: sub,
      title,
      userGeneratedContent: { text: title },
      postData: { lvl: id },
      textFallback: { text: `${title} Wire up to ${p.limit} blocks. Play it on new Reddit or the app.` },
    });
    await saveLevelPost(id, post.id);
    return c.json<ActionResponse>({ ok: true, message: 'Level published.', url: permalink(post.permalink) });
  } catch (e) {
    console.error('level post failed', e);
    return c.json<ActionResponse>({ ok: false, message: 'Could not post the level.' });
  }
});

/** Picks another post to play, one the player has not served if there is one. */
api.post('/next', async (c) => {
  const user = (await reddit.getCurrentUsername()) ?? null;
  const { p } = await postOrigin();
  const pool = (await catalog(user)).filter((l) => l.day !== p.day);
  const fresh = pool.filter((l) => !l.played);
  const from = fresh.length ? fresh : pool;
  const pick = from[Math.floor(Math.random() * from.length)];
  if (!pick) return c.json<ActionResponse>({ ok: false, message: 'No other levels yet. Make one!' });
  return c.json<ActionResponse>({
    ok: true,
    message: fresh.length ? 'Off to a new kitchen.' : 'You have played them all. Here is a rerun.',
    url: pick.url,
  });
});

/** The community hub: today's order, featured player levels and the full list. */
api.get('/hub', async (c) => {
  try {
    const user = (await reddit.getCurrentUsername()) ?? null;
    const today = todayNumber();
    const levels = await catalog(user);
    const featured = levels
      .filter(isCustom)
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 3);
    return c.json<HubResponse>({
      type: 'hub',
      dateLabel: dateLabel(today),
      today: levels.find((l) => l.day === today) ?? null,
      featured,
      levels,
    });
  } catch (e) {
    console.error('hub failed', e);
    return fail(c, 'Could not open the hub.', 500);
  }
});

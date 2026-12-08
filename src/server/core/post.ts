import { context, reddit } from '@devvit/web/server';
import { clock } from '../../shared/time';
import { dateLabel, puzzleFor, todayNumber, weekdayName } from './days';
import { buildLevel } from '../../shared/levels';
import { SEED_LEVELS } from '../data/seed';
import {
  claimPost,
  claimSeed,
  getStats,
  hubPost,
  newLevelId,
  postFor,
  releasePost,
  releaseSeed,
  saveHubPost,
  saveLevel,
  saveLevelPost,
  savePost,
  topChefs,
} from './store';

const TIER_WORD: Record<number, string> = {
  1: 'an easy one',
  2: 'warming up',
  3: 'getting saucy',
  4: 'loop day',
  5: 'a big bowl',
  6: 'Chef’s Special',
  7: 'Chef’s Special',
};

export function titleFor(day: number): string {
  const p = puzzleFor(day);
  return `Order #${day} · ${dateLabel(day)}: turn ${p.source} into ${p.target} (${TIER_WORD[p.tier ?? 1] ?? 'fresh'})`;
}

export async function createOrderPost(day: number) {
  const p = puzzleFor(day);
  return reddit.submitCustomPost({
    subredditName: context.subredditName ?? '',
    title: titleFor(day),
    postData: { day },
    textFallback: {
      text: `Number Factory, order #${day}: wire noodle blocks so the cat machine's ${p.source} reaches the basket as exactly ${p.target}. Open this post on new Reddit or the app to play.`,
    },
  });
}

type PostId = Parameters<typeof reddit.submitComment>[0]['id'];

/** Leaves a short recap of yesterday's order on today's post, to start the conversation. */
async function recap(postId: PostId, day: number): Promise<void> {
  const y = day - 1;
  if (y < 1) return;
  const p = puzzleFor(y);
  const [stats, top] = await Promise.all([getStats(p), topChefs(y, 3)]);
  const lines = [
    `**Fresh order up.** ${weekdayName(day)}'s order is #${day}. Post your blocks and time below (spoiler-tag your recipe with \`>!like this!<\`).`,
  ];
  if (stats.served > 0) {
    const atPar = stats.hist.slice(0, p.par + 1).reduce((a, b) => a + b, 0);
    const pct = Math.round((atPar / stats.served) * 100);
    const medals = ['1st', '2nd', '3rd'];
    lines.push(
      '',
      `Yesterday, order #${y} (${p.source} into ${p.target}): ${stats.served} chef${stats.served === 1 ? '' : 's'} served it and ${pct}% hit par (${p.par}).`,
      ...top.map(
        (c, i) =>
          `${medals[i]} u/${c.name}: ${c.cost} block${c.cost === 1 ? '' : 's'} in ${clock(c.ms)}`
      )
    );
  }
  const c = await reddit.submitComment({ id: postId, text: lines.join('\n') });
  try {
    await c.distinguish(true);
  } catch {
    // Pinning needs mod rights; the recap is still useful unpinned.
  }
}

/** Posts today's order once. Safe to call from cron, install and the mod menu. */
export async function ensureTodayPost(): Promise<{
  postId: string;
  created: boolean;
}> {
  const day = todayNumber();
  const existing = await postFor(day);
  if (existing && existing !== 'pending')
    return { postId: existing, created: false };
  if (!(await claimPost(day))) {
    throw new Error('Another request is already posting today’s order.');
  }
  try {
    const post = await createOrderPost(day);
    await savePost(day, post.id);
    try {
      await recap(post.id, day);
    } catch (e) {
      console.error('recap failed', e);
    }
    return { postId: post.id, created: true };
  } catch (e) {
    await releasePost(day);
    throw e;
  }
}

/** Posts the community hub and pins it. Each call makes a fresh hub: the mod menu uses it to replace a removed one. */
export async function createHubPost(): Promise<string> {
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName ?? '',
    title: 'Number Factory: start here',
    entry: 'hub',
    postData: { hub: 1 },
    textFallback: {
      text: "Number Factory's hub: today's order, featured player levels, every level to browse, and the level maker. Open this post on new Reddit or the app.",
    },
  });
  await saveHubPost(post.id);
  try {
    await post.sticky(1);
  } catch (e) {
    console.error('hub pin failed', e);
  }
  return post.id;
}

/** Posts the hub once, on install. */
export async function ensureHubPost(): Promise<string> {
  return (await hubPost()) ?? createHubPost();
}

/** Posts the starter levels once. Returns how many went up. */
export async function seedLevels(author: string): Promise<number> {
  if (!(await claimSeed())) return 0;
  let n = 0;
  try {
    for (const draft of SEED_LEVELS) {
      const id = await newLevelId();
      const built = buildLevel(draft, id);
      if (!built.ok) {
        console.error('seed level rejected', draft.name, built.reason);
        continue;
      }
      const p = built.puzzle;
      await saveLevel(id, { puzzle: p, author });
      const title = `New level: "${p.name}". Turn ${p.source} into ${p.target}.`;
      const post = await reddit.submitCustomPost({
        subredditName: context.subredditName ?? '',
        title,
        postData: { lvl: id },
        textFallback: {
          text: `${title} Wire up to ${p.limit} blocks. Play it on new Reddit or the app.`,
        },
      });
      await saveLevelPost(id, post.id);
      n++;
    }
  } catch (e) {
    console.error('seeding stopped', e);
    if (n === 0) await releaseSeed();
  }
  return n;
}

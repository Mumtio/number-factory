import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, reddit } from '@devvit/web/server';
import { createHubPost, ensureTodayPost, seedLevels } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const { postId, created } = await ensureTodayPost();
    return c.json<UiResponse>(
      {
        showToast: created ? 'Today’s order is up.' : 'Today’s order was already posted.',
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${postId}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not post today’s order.' }, 400);
  }
});

menu.post('/hub-create', async (c) => {
  try {
    const postId = await createHubPost();
    return c.json<UiResponse>(
      {
        showToast: 'Hub posted and pinned.',
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating hub: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not post the hub.' }, 400);
  }
});

menu.post('/seed-levels', async (c) => {
  try {
    const author = (await reddit.getCurrentUsername()) ?? context.subredditName ?? 'NumberFactory';
    const n = await seedLevels(author);
    return c.json<UiResponse>({ showToast: n ? `Posted ${n} starter levels.` : 'Starter levels are already up.' }, 200);
  } catch (error) {
    console.error(`Error seeding levels: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not post the starter levels.' }, 400);
  }
});

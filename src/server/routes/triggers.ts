import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { ensureHubPost, ensureTodayPost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const { postId } = await ensureTodayPost();
    try {
      await ensureHubPost();
    } catch (e) {
      console.error('hub post failed', e);
    }
    return c.json<TriggerResponse>({ status: 'success', message: `Today's order is post ${postId}` }, 200);
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});

/** Upgrades post the hub too, so existing communities get it without a mod action. */
triggers.post('/on-app-upgrade', async (c) => {
  try {
    const postId = await ensureHubPost();
    return c.json<TriggerResponse>({ status: 'success', message: `Hub is post ${postId}` }, 200);
  } catch (error) {
    console.error(`Error creating hub: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create hub' }, 400);
  }
});

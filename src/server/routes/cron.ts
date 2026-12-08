import { Hono } from 'hono';
import { ensureTodayPost } from '../core/post';

export const cron = new Hono();

/** Runs a few minutes after every UTC midnight and posts the new order. */
cron.post('/daily-order', async (c) => {
  try {
    const r = await ensureTodayPost();
    return c.json({ status: 'ok', ...r }, 200);
  } catch (error) {
    console.error(`Daily order failed: ${error}`);
    return c.json({ status: 'error' }, 500);
  }
});

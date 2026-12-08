import type { Puzzle } from '../../shared/engine';
import bank from '../data/daily.json';

/** Order #1 was served on 1 December 2026 (UTC). A new order every UTC midnight. */
const EPOCH = Date.UTC(2026, 11, 1);
const DAY = 86400000;
const ORDERS: Puzzle[] = bank;

export function todayNumber(now = Date.now()): number {
  return Math.floor((now - EPOCH) / DAY) + 1;
}

export function msUntilNext(now = Date.now()): number {
  return DAY - ((now - EPOCH) % DAY);
}

export function puzzleFor(day: number): Puzzle {
  // After the bank runs out it repeats, a year later, under the new number.
  const n = ORDERS.length;
  const base = ORDERS[(((day - 1) % n) + n) % n];
  if (!base) throw new Error('empty order bank');
  return { ...base, day };
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function dateLabel(day: number): string {
  const d = new Date(EPOCH + (day - 1) * DAY);
  return WD[d.getUTCDay()] + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCDate();
}

export function weekdayName(day: number): string {
  const full = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return full[new Date(EPOCH + (day - 1) * DAY).getUTCDay()] ?? '';
}

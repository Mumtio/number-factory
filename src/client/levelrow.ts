import type { LevelCard } from '../shared/api';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const plays = (n: number) => `${n} play${n === 1 ? '' : 's'}`;
const title = (l: LevelCard) => (l.author ? l.name : `Order #${l.day}`);

/** One tappable level row, as the hub and the browse page list them. */
export function row(l: LevelCard): string {
  const by = l.author ? `by u/${esc(l.author)}` : `${l.source} into ${l.target}`;
  return (
    `<li><button class="hb-row" type="button" data-url="${esc(l.url)}">` +
    `<span class="hb-rn">${esc(title(l))}${l.played ? ' <i class="hb-done" aria-label="played">✓</i>' : ''}</span>` +
    `<span class="hb-rm">${by} · ${plays(l.plays)}</span>` +
    `<span class="hb-badge sm ${l.level}">${l.level}</span></button></li>`
  );
}

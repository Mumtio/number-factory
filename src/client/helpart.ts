/* Small in-game pictures for the help card: one per rule, drawn with the board's pixel kit. */
import { blockDef } from '../shared/engine';
import { P, bowl, pbox, ptext, tint } from './pixel';

const W = 168;
const H = 76;

function crate(x: number, y: number, type: string): string {
  const d = blockDef(type);
  return pbox(x, y, 48, 36, d.color, { s: 3, hi: tint(d.color, 0.45), lo: tint(d.color, -0.18) }) + ptext(d.label, x + 24, y + 11, 2, P.ink, 'middle');
}
function dot(x: number, y: number, fill: string): string {
  return `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" fill="${P.ink}"/><rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="${fill}"/>`;
}
function wire(d: string, color: string): string {
  return `<path d="${d}" stroke="${P.ink}" stroke-width="8" fill="none" shape-rendering="auto"/><path d="${d}" stroke="${color}" stroke-width="4" fill="none" shape-rendering="auto"/>`;
}
function floor(): string {
  let h = `<rect width="${W}" height="${H}" fill="#ead0a8"/>`;
  for (let y = 0, r = 0; y < H; y += 16, r++) for (let x = (r % 2) * 16; x < W; x += 32) h += `<rect x="${x}" y="${y}" width="16" height="16" fill="#e3c69b"/>`;
  return h;
}
const svg = (body: string) => `<svg class="hpic" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;

/** Take a crate off the pantry shelf and put it on the floor. */
export function picDrag(): string {
  return svg(
    floor() +
      `<rect x="0" y="48" width="72" height="28" fill="${P.wall}"/><rect x="0" y="48" width="72" height="4" fill="${P.ink}"/><rect x="0" y="66" width="72" height="6" fill="${P.shelf}"/>` +
      `<g opacity=".45">${crate(12, 30, 'add3')}</g>` +
      `<path d="M44 34 C70 10 96 8 112 18" stroke="${P.ink}" stroke-width="4" stroke-dasharray="6 6" fill="none" shape-rendering="auto"/><path d="M106 10 116 18 104 24" stroke="${P.ink}" stroke-width="4" fill="none" shape-rendering="auto"/>` +
      crate(108, 22, 'add3')
  );
}
/** Wire a yellow out-dot to a white in-dot. */
export function picWire(): string {
  return svg(floor() + wire('M58 38 C86 38 82 38 110 38', '#fbeccb') + crate(8, 20, 'mul2') + crate(112, 20, 'add3') + dot(58, 38, P.noodle) + dot(110, 38, P.cream));
}
/** Tap a wire to cut it. */
export function picCut(): string {
  return svg(
    floor() + wire('M58 38 C70 38 72 38 76 38', '#fbeccb') + wire('M92 38 C96 38 98 38 110 38', '#fbeccb') +
      crate(8, 20, 'mul2') + crate(112, 20, 'add3') + dot(58, 38, P.noodle) + dot(110, 38, P.cream) +
      `<rect x="80" y="26" width="4" height="6" fill="${P.red}"/><rect x="80" y="44" width="4" height="6" fill="${P.red}"/><rect x="70" y="36" width="6" height="4" fill="${P.red}"/><rect x="88" y="36" width="6" height="4" fill="${P.red}"/>`
  );
}
/** Press COOK: the number rides the wire into the bowl. */
export function picCook(): string {
  return svg(
    floor() + wire('M18 40 C60 40 80 40 112 40', '#f2c46d') +
      pbox(40, 26, 36, 28, P.noodle, { s: 3, hi: P.goldLight, lo: P.goldDark }) + ptext('6', 58, 33, 2, P.ink, 'middle') +
      bowl(116, 30, true, 4)
  );
}
/** A check: green to the bowl, red back to the start of the loop. */
export function picCheck(): string {
  return svg(
    floor() +
      wire('M60 24 C72 24 72 24 84 24', '#fbeccb') +
      wire('M132 24 C146 24 146 24 150 24', '#b5e2c0') +
      wire('M108 52 C108 72 4 72 4 30 C4 24 6 24 8 24', '#f3c3ca') +
      crate(8, 6, 'mul2') + crate(84, 6, 'gt20') +
      dot(60, 24, P.noodle) + dot(84, 24, P.cream) + dot(132, 24, P.green) + dot(108, 46, P.pink) + dot(8, 24, P.cream) +
      bowl(144, 10, false, 2)
  );
}

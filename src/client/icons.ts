/* Pixel icons, authored on a grid and drawn with the same sprite renderer as the board. */
import { P, ptext, sprite } from './pixel';

const ICONS: Record<string, { rows: readonly string[]; pal: Record<string, string> }> = {
  flame: {
    rows: ['....OO......', '...ORO......', '...ORRO..O..', '..ORRRO.ORO.', '..ORRRROORO.', '.ORRYRRRRRO.', '.ORYYYRRRRO.', 'ORRYYYYRRRRO', 'ORYYWWYYRRRO', 'ORYYWWYYYRRO', '.ORYYYYYYRO.', '..OOOOOOOO..'],
    pal: { O: P.ink, R: P.red, Y: P.gold, W: P.goldLight },
  },
  bowl: {
    rows: ['....W...W...W...', '...W...W...W....', '................', '..YYYYYYYYYYYY..', 'OOOOOOOOOOOOOOOO', 'OCCCCCCCCCCCCCCO', 'ORRRRRRRRRRRRRRO', '.ORRCRRRRRRCRRO.', '.ORRRRRRRRRRRRO.', '..ORRRRRRRRRRO..', '...OOOOOOOOOO...', '.....OOOOOO.....'],
    pal: { O: P.ink, W: P.white, Y: P.noodle, C: P.cream, R: P.red },
  },
  bulb: {
    rows: ['...OOOO...', '..OYYYYO..', '.OYWYYYYO.', '.OYWYYYYO.', '.OYYYYYYO.', '..OYYYYO..', '...OYYO...', '...OOOO...', '...OGGO...', '...OOOO...'],
    pal: { O: P.ink, Y: P.gold, W: P.goldLight, G: '#a99aa8' },
  },
  close: {
    rows: ['OO....OO', '.OO..OO.', '..OOOO..', '...OO...', '..OOOO..', '.OO..OO.', 'OO....OO'],
    pal: { O: P.ink },
  },
  soundOn: {
    rows: ['....O.....', '...OO...O.', 'OOOWO.O..O', 'OWWWO..O.O', 'OWWWO..O.O', 'OOOWO.O..O', '...OO...O.', '....O.....'],
    pal: { O: P.ink, W: P.cream },
  },
  soundOff: {
    rows: ['....O.....', '...OO.....', 'OOOWO.O.O.', 'OWWWO..O..', 'OWWWO.O.O.', 'OOOWO.....', '...OO.....', '....O.....'],
    pal: { O: P.ink, W: P.cream },
  },
  trash: {
    rows: ['....OOOO....', 'OOOOOOOOOOOO', 'OLLLLLLLLLLO', 'OOOOOOOOOOOO', '.OGGGGGGGGO.', '.OGGOGGOGGO.', '.OGGOGGOGGO.', '.OGGOGGOGGO.', '.OGGOGGOGGO.', '.OGGGGGGGGO.', '.OGGGGGGGGO.', '..OOOOOOOO..'],
    pal: { O: P.ink, L: '#dfe3e8', G: '#b6c0cc' },
  },
  pencil: {
    rows: ['.........OO.', '........OPPO', '.......OYOPO', '......OYYYO.', '.....OYYYO..', '....OYYYO...', '...OYYYO....', '..OYYYO.....', '.OCYYO......', '.OCCO.......', 'OKOO........', 'OO..........'],
    pal: { O: P.ink, P: P.pink, Y: P.gold, C: P.cream, K: P.ink },
  },
  pot: {
    rows: ['...W...W...W..', '..W...W...W...', '..............', '....OOOOOO....', 'OOOOOOOOOOOOOO', 'OCCCCCCCCCCCCO', 'OOOOOOOOOOOOOO', '.ORRRRRRRRRRO.', 'OORRRRRRRRRROO', '.ORRRRRRRRRRO.', '.ORRRRRRRRRRO.', '..OOOOOOOOOO..'],
    pal: { O: P.ink, W: P.white, C: P.cream, R: P.red },
  },
};

/** An inline SVG icon. Sized by CSS; crisp at any size. */
export function icon(name: keyof typeof ICONS | string, cls = 'pxi'): string {
  const ic = ICONS[name];
  if (!ic) return '';
  const w = ic.rows[0]?.length ?? 8;
  const h = ic.rows.length;
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${sprite(ic.rows, ic.pal, 0, 0, 1)}</svg>`;
}

/** The help glyph: a bitmap question mark. */
export function helpIcon(): string {
  return `<svg class="pxi" viewBox="0 0 5 7" shape-rendering="crispEdges" aria-hidden="true">${ptext('?', 0, 0, 1, P.ink)}</svg>`;
}

/** A small swatch of a block for the help card: the block colour and its bitmap label. */
export function blockSwatch(label: string, color: string): string {
  return `<svg class="sw" viewBox="0 0 30 14" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="0" width="28" height="14" fill="${P.ink}"/><rect x="0" y="1" width="30" height="12" fill="${P.ink}"/><rect x="1" y="1" width="28" height="12" fill="${color}"/>${ptext(label, 15, 3, 1, P.ink, 'middle')}</svg>`;
}

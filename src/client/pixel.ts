/*
 * Pixel art kit for the noodle stall. Everything is drawn from 1-bit-ish
 * sprite strings and stepped boxes into SVG rects, so it stays crisp at any
 * scale and ships no image files.
 */

export const P = {
  ink: '#4a3446',
  cream: '#fbf1df',
  white: '#ffffff',
  sky1: '#a9d4e8',
  sky2: '#bfe0ee',
  sky3: '#d3e9f2',
  sky4: '#e4f1f5',
  cloudShade: '#e3eef3',
  mtnFar: '#c5d6e6',
  mtnNear: '#a9c1d9',
  leaf: '#8cc48a',
  leafDark: '#6aa271',
  leafLight: '#b0d9a2',
  trunk: '#8a5a3c',
  wood: '#d6a77a',
  woodDark: '#b98a60',
  woodLight: '#e6c197',
  shelf: '#8f6648',
  shelfLight: '#a97c5a',
  wall: '#c79a70',
  wallLine: '#b88a62',
  red: '#d9776f',
  redDark: '#b85e58',
  gold: '#f2c46d',
  goldDark: '#c99a4a',
  goldLight: '#fbe3a6',
  noodle: '#f5d78a',
  green: '#86c99a',
  pink: '#eea5b0',
};

type Pal = Record<string, string>;

/** A sprite drawn from strings. '.' is clear; other characters index the palette. Runs merge into one rect. */
export function sprite(rows: readonly string[], pal: Pal, x: number, y: number, s: number): string {
  let h = '';
  rows.forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      const ch = row[c] ?? '.';
      let e = c + 1;
      while (e < row.length && row[e] === ch) e++;
      const fill = pal[ch];
      if (ch !== '.' && fill) h += `<rect x="${x + c * s}" y="${y + r * s}" width="${(e - c) * s}" height="${s}" fill="${fill}"/>`;
      c = e;
    }
  });
  return h;
}

/** A box with stepped corners, an ink outline, a top highlight and a bottom shade. */
export function pbox(x: number, y: number, w: number, h: number, fill: string, o: { s?: number; hi?: string; lo?: string; line?: string; drop?: boolean } = {}): string {
  const s = o.s ?? 4;
  const line = o.line ?? P.ink;
  let r = '';
  if (o.drop) r += `<rect x="${x + s}" y="${y + h}" width="${w - s}" height="${s}" fill="${P.ink}" opacity=".22"/>`;
  r += `<rect x="${x + s}" y="${y}" width="${w - 2 * s}" height="${h}" fill="${line}"/><rect x="${x}" y="${y + s}" width="${w}" height="${h - 2 * s}" fill="${line}"/>`;
  r += `<rect x="${x + s}" y="${y + s}" width="${w - 2 * s}" height="${h - 2 * s}" fill="${fill}"/>`;
  if (o.hi) r += `<rect x="${x + s}" y="${y + s}" width="${w - 2 * s}" height="${s}" fill="${o.hi}"/>`;
  if (o.lo) r += `<rect x="${x + s}" y="${y + h - 2 * s}" width="${w - 2 * s}" height="${s}" fill="${o.lo}"/>`;
  return r;
}

/** Mix a hex colour toward black (f < 0) or white (f > 0). */
export function tint(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/* ---------- bitmap font: digits and maths signs, 5x7 ---------- */
const GLYPHS: Record<string, readonly string[]> = {
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '−': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '×': ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '.....'],
  '÷': ['.....', '..#..', '.....', '#####', '.....', '..#..', '.....'],
  '>': ['#....', '.#...', '..#..', '...#.', '..#..', '.#...', '#....'],
  '<': ['....#', '...#.', '..#..', '.#...', '..#..', '...#.', '....#'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  '²': ['###', '..#', '.#.', '###', '...', '...', '...'],
  '√': ['...####', '...#...', '...#...', '#..#...', '.#.#...', '..##...', '...#...'],
  '⇄': ['...#.', '#####', '...#.', '.....', '.#...', '#####', '.#...'],
  '³': ['###', '..#', '.##', '..#', '###', '...', '...'],
  'Σ': ['#####', '.#...', '..#..', '...#.', '..#..', '.#...', '#####'],
  '%': ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'],
  '&': ['.##..', '#..#.', '.##..', '.#..#', '#.##.', '#..#.', '.##.#'],
};

export function textWidth(str: string, s: number): number {
  let w = 0;
  for (const ch of str) w += ((GLYPHS[ch]?.[0]?.length ?? 5) + 1) * s;
  return Math.max(0, w - s);
}

/** Bitmap text. anchor is the x position meaning; y is the top of the glyphs. */
export function ptext(str: string, x: number, y: number, s: number, fill: string, anchor: 'start' | 'middle' | 'end' = 'start', shadow?: string): string {
  const w = textWidth(str, s);
  let cx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  cx = Math.round(cx);
  let h = '';
  for (const ch of str) {
    const g = GLYPHS[ch];
    if (!g) {
      cx += 6 * s;
      continue;
    }
    if (shadow) h += sprite(g, { '#': shadow }, cx, y + s, s);
    h += sprite(g, { '#': fill }, cx, y, s);
    cx += ((g[0]?.length ?? 5) + 1) * s;
  }
  return h;
}

/* ---------- sprites ---------- */
const CAT = [
  '....OOOOOOOO....',
  '...OWWWWWWWWO...',
  '..OWWWWWWWWWWO..',
  '..OWWWWWWWWWWO..',
  'OO.OWWWWWWWWO.OO',
  'OCO.OhhhhhhO.OCO',
  'OCPOOOOOOOOOOPCO',
  'OCCCCCCCCCCCCCCO',
  'OCCCWKCCCCWKCCCO',
  'OCCCKKCCCCKKCCCO',
  'OCCCKKCCCCKKCCCO',
  'OCPPCCCCCCCCPPCO',
  'OCCCCCCPPCCCCCCO',
  'OCCCCOCOOCOCCCCO',
  '.OCCCCOCCOCCCCO.',
  '..OOCCCCCCCCOO..',
  '...OWWWWWWWWO...',
  '..OWWWWWWWWWWO..',
];
const CAT_PAL: Pal = { O: P.ink, W: P.white, h: '#e6dccd', C: '#eab27a', c: '#d39462', P: '#eea5b0', K: P.ink };

const KID_TOP = [
  '......OOOOOOOO......',
  '....OOTTTTTTTTOO....',
  '...OTTTTTTTTTTTTO...',
  '...OTTTTTTTTTTTTO...',
  '..OOOOOOOOOOOOOOOO..',
  '...OSSSSSSSSSSSSO...',
  '...OSSSSSSSSSSSSO...',
];
const KID_FACE: Record<'idle' | 'win' | 'wrong', readonly string[]> = {
  idle: ['...OSSKSSSSSSKSSO...', '...OSSKSSSSSSKSSO...', '...OSPPSSSSSSPPSO...', '...OSSSSSMMSSSSSO...'],
  win: ['...OSSKSSSSSSKSSO...', '...OSKSKSSSSKSKSO...', '...OSPPSSSSSSPPSO...', '...OSSSMMMMMMSSSO...'],
  wrong: ['...OSKKSSSSSSKKSO...', '...OSSSSSSSSSSSSO...', '...OSPPSSSSSSPPSO...', '...OSSSSSMMSSSSSO...'],
};
const KID_BODY = [
  '....OSSSSSSSSSSO....',
  '.....OOSSSSSSOO.....',
  '....OGGGOSSOGGGO....',
  '...OGGGGGOOGGGGGO...',
  '..OGGGGGGGGGGGGGGO..',
  '..OGGGGGGGGGGGGGGO..',
  '..OGGOGGGGGGGGOGGO..',
  '..OGGOGGGGGGGGOGGO..',
  '..OGGOGGGGGGGGOGGO..',
  '..OOOOGGGGGGGGOOOO..',
  '.....OBBBBBBBBO.....',
  '.....OBBBBBBBBO.....',
  '.....OBBBOOBBBO.....',
  '.....OBBBOOBBBO.....',
  '....OOOOO..OOOOO....',
  '....OOOOO..OOOOO....',
];
const KID_PAL: Pal = { O: P.ink, T: '#6fb5ae', S: '#f8d4b4', K: P.ink, P: '#eea5b0', M: '#b86a6a', G: '#95c98f', B: '#7e98c9' };

const BOWL = ['OOOOOOOOOOOO', 'OWWWWWWWWWWO', 'ORRRRRRRRRRO', '.ORRWRRWRRO.', '..ORRRRRRO..', '...OOOOOO...'];
const BOWL_PAL: Pal = { O: P.ink, W: P.cream, R: P.red };
const NOODLES = ['..Y..Y..Y...', '.YYY.YYYYYY.', 'YYYYYYYYYYYY'];

const COIN = ['..OOOO..', '.OYYYYO.', 'OYHHYYdO', 'OYHYYYdO', 'OYYYYYdO', 'OYYYYddO', '.OddddO.', '..OOOO..'];

const CLOUD = ['.....WWWW.......', '...WWWWWWWW.WWW.', '..WWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWWW', 'ssssssssssssssss'];
const TREE = ['....LLLL....', '..LLLLGGLL..', '.LLGGGGGGLL.', 'LLGGGGGGGGGL', 'LGGGGGGGGGGD', 'GGGGGGGGGGDD', '.GGGGGGGGDD.', '..DDDDDDDD..', '.....TT.....', '.....TT.....', '.....TT.....'];
const STAR = ['..Y..', '..Y..', 'YYYYY', '..Y..', '..Y..'];

export function catChef(x: number, y: number, s = 4): string {
  // whiskers reach past the cheeks on both sides
  let w = '';
  for (const r of [10.5, 12]) {
    const wy = y + r * s;
    w += `<rect x="${x - 3 * s}" y="${wy}" width="${5 * s}" height="${s / 2}" fill="${P.ink}"/><rect x="${x + 14 * s}" y="${wy}" width="${5 * s}" height="${s / 2}" fill="${P.ink}"/>`;
  }
  return sprite(CAT, CAT_PAL, x, y, s) + w;
}
export function kid(x: number, y: number, face: 'idle' | 'win' | 'wrong', s = 4): string {
  return sprite([...KID_TOP, ...KID_FACE[face], ...KID_BODY], KID_PAL, x, y, s);
}
export function bowl(x: number, y: number, full: boolean, s = 4): string {
  return (full ? sprite(NOODLES, { Y: P.noodle }, x, y - 3 * s, s) : '') + sprite(BOWL, BOWL_PAL, x, y, s);
}
export function coin(x: number, y: number, s: number, on: boolean): string {
  const pal: Pal = on ? { O: P.ink, Y: P.gold, H: P.goldLight, d: P.goldDark } : { O: '#a99aa8', Y: '#e9e1e6', H: '#f6f1f4', d: '#d3c8cf' };
  return sprite(COIN, pal, x, y, s);
}
export function cloud(x: number, y: number, s: number): string {
  return sprite(CLOUD, { W: P.white, s: P.cloudShade }, x, y, s);
}
export function tree(x: number, y: number, s: number): string {
  return sprite(TREE, { L: P.leafLight, G: P.leaf, D: P.leafDark, T: P.trunk }, x, y, s);
}
export function star(x: number, y: number, s: number, color = P.gold): string {
  return sprite(STAR, { Y: color }, x, y, s);
}

/** A stepped mountain range across width w, base at y. */
function range(w: number, y: number, step: number, peaks: number[], color: string): string {
  let h = '';
  for (let x = 0; x < w; x += step) {
    let top = 0;
    for (let i = 0; i < peaks.length; i += 2) {
      const px = (peaks[i] ?? 0) * w;
      const ph = peaks[i + 1] ?? 0;
      top = Math.max(top, ph - Math.abs(x + step / 2 - px) * 0.55);
    }
    top = Math.round(Math.max(0, top) / step) * step;
    if (top > 0) h += `<rect x="${x}" y="${y - top}" width="${step}" height="${top}" fill="${color}"/>`;
  }
  return h;
}

/** The backdrop: sky bands, clouds, mountains, trees, then the wooden boardwalk where machines are built. */
export function scene(W: number, H: number, ground: number): string {
  const band = ground / 4;
  let h =
    `<rect width="${W}" height="${band}" fill="${P.sky1}"/>` +
    `<rect y="${band}" width="${W}" height="${band}" fill="${P.sky2}"/>` +
    `<rect y="${band * 2}" width="${W}" height="${band}" fill="${P.sky3}"/>` +
    `<rect y="${band * 3}" width="${W}" height="${ground - band * 3}" fill="${P.sky4}"/>`;
  h += cloud(W * 0.3, ground * 0.12, 4) + cloud(W * 0.68, ground * 0.3, 3) + (W > 600 ? cloud(W * 0.05, ground * 0.42, 3) : '');
  h += range(W, ground, 8, [0.15, ground * 0.55, 0.5, ground * 0.42, 0.85, ground * 0.6], P.mtnFar);
  h += range(W, ground, 8, [0.3, ground * 0.32, 0.7, ground * 0.36], P.mtnNear);
  const ts = 4;
  const th = 11 * ts;
  for (let x = -20; x < W; x += W > 600 ? 150 : 120) h += tree(x + ((x * 7) % 40), ground - th + 4, ts);
  // boardwalk
  h += `<rect y="${ground}" width="${W}" height="${H - ground}" fill="${P.wood}"/>`;
  h += `<rect y="${ground}" width="${W}" height="6" fill="${P.ink}" opacity=".85"/><rect y="${ground + 6}" width="${W}" height="4" fill="${P.woodLight}"/>`;
  let row = 0;
  for (let y = ground + 34; y < H; y += 30, row++) {
    h += `<rect y="${y}" width="${W}" height="3" fill="${P.woodDark}" opacity=".55"/>`;
    for (let x = (row % 2) * 70; x < W; x += 140) h += `<rect x="${x}" y="${y - 27}" width="3" height="27" fill="${P.woodDark}" opacity=".35"/>`;
  }
  return h;
}

/** The noodle stall: striped awning, the cat chef, and a counter showing the starting number. Origin is the counter's top-left area; the awning reaches 38px above. */
export function stallArt(src: string, indoor = false): string {
  let aw = '';
  if (indoor) {
    // a noren curtain over the kitchen pass
    aw += `<rect x="-8" y="-38" width="120" height="8" fill="${P.ink}"/><rect x="-6" y="-36" width="116" height="4" fill="${P.woodLight}"/>`;
    for (let i = 0; i < 4; i++) {
      const x = -4 + i * 28;
      aw += `<rect x="${x}" y="-30" width="26" height="26" fill="${P.ink}"/><rect x="${x + 3}" y="-30" width="20" height="23" fill="#5d72a8"/>`;
    }
    aw += sprite(['WWWWWWWW', '.WWWWWW.', '..WWWW..'], { W: P.cream }, 44, -22, 2);
  } else {
    aw += pbox(-8, -38, 120, 30, P.red, { lo: P.redDark });
    for (let x = 4; x < 96; x += 24) aw += `<rect x="${x + 12}" y="-34" width="12" height="18" fill="${P.cream}"/>`;
    for (let x = -4; x < 108; x += 16) aw += `<rect x="${x}" y="-8" width="12" height="6" fill="${P.ink}"/><rect x="${x + 4}" y="-8" width="4" height="2" fill="${P.red}"/>`;
  }
  const post = (x: number) => `<rect x="${x}" y="-6" width="10" height="90" fill="${P.ink}"/><rect x="${x + 3}" y="-6" width="4" height="90" fill="${P.woodDark}"/>`;
  const ns = textWidth(src, 4) <= 72 ? 4 : 3;
  return (
    post(2) + post(92) + aw +
    catChef(20, 12) +
    pbox(-6, 72, 116, 70, P.wood, { hi: P.woodLight, lo: P.woodDark, drop: true }) +
    pbox(8, 78, 88, 60, P.cream) +
    `<text x="52" y="96" text-anchor="middle" class="disp-c">START</text>` +
    ptext(src, 52, 101 + (4 - ns) * 4, ns, P.ink, 'middle')
  );
}

const hand = (x: number, y: number) => `<rect x="${x}" y="${y}" width="10" height="10" fill="${P.ink}"/><rect x="${x + 2}" y="${y + 2}" width="6" height="6" fill="#f8d4b4"/>`;

/** The customer: a speech bubble with the number they want, and a bowl held out for the noodles. */
export function customerArt(target: string, state: 'idle' | 'win' | 'wrong'): string {
  const win = state === 'win';
  const ts = textWidth(target, 4) <= 84 ? 4 : 3;
  const bub = win ? '#e0f2e3' : P.cream;
  const tail =
    `<rect x="66" y="-28" width="16" height="4" fill="${bub}"/><rect x="66" y="-24" width="4" height="4" fill="${P.ink}"/><rect x="70" y="-24" width="8" height="4" fill="${bub}"/>` +
    `<rect x="78" y="-28" width="4" height="8" fill="${P.ink}"/><rect x="70" y="-20" width="8" height="4" fill="${P.ink}"/>`;
  const sparks = win ? `<g class="peek">${star(-14, -40, 4)}${star(132, 6, 3)}${star(120, -64, 3, P.white)}</g>` : '';
  return (
    pbox(18, -96, 116, 72, bub, { drop: true }) + tail +
    `<text x="76" y="-76" text-anchor="middle" class="disp-c">${win ? 'YUM!' : 'I WANT'}</text>` +
    ptext(target, 76, -68, ts, P.ink, 'middle') +
    kid(46, 6, state) + bowl(62, 62, win) + hand(56, 70) + hand(106, 70) + sparks
  );
}

/** Mountains and trees on a transparent ground line at y = H, for the title card. */
export function hills(W: number, H: number): string {
  let h = range(W, H, 8, [0.12, H * 0.8, 0.5, H * 0.62, 0.9, H * 0.86], P.mtnFar);
  h += range(W, H, 8, [0.3, H * 0.5, 0.72, H * 0.56], P.mtnNear);
  for (let x = -16; x < W; x += 110) h += tree(x + ((x * 7) % 30), H - 44 + 4, 4);
  return h;
}

const LANTERN = ['...OO...', '.OOOOOO.', 'ORRRRRRO', 'ORrRRrRO', 'ORRRRRRO', 'ORrRRrRO', 'ORRRRRRO', '.OOOOOO.', '...YY...', '...YY...'];

/** A window in the shop wall, looking out at the sky. */
function shopWindow(x: number, y: number, w: number, h: number): string {
  const ix = x + 8, iy = y + 8, iw = w - 16, ih = h - 16;
  return (
    pbox(x, y, w, h, P.wood, { hi: P.woodLight, lo: P.woodDark }) +
    `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih / 2}" fill="${P.sky2}"/><rect x="${ix}" y="${iy + ih / 2}" width="${iw}" height="${ih / 2}" fill="${P.sky4}"/>` +
    cloud(ix + 8, iy + 10, 2) +
    `<rect x="${ix + iw / 2 - 2}" y="${iy}" width="4" height="${ih}" fill="${P.woodDark}"/><rect x="${ix}" y="${iy + ih / 2 - 2}" width="${iw}" height="4" fill="${P.woodDark}"/>` +
    `<rect x="${x - 6}" y="${y + h - 4}" width="${w + 12}" height="8" fill="${P.ink}"/><rect x="${x - 4}" y="${y + h - 2}" width="${w + 8}" height="4" fill="${P.woodLight}"/>`
  );
}

/** The inside of the noodle shop: striped wallpaper, windows, lanterns, a bowl shelf, wood wainscot and a tiled floor. Bleeds past the edges so letterboxing never shows a gap. */
export function interior(W: number, H: number, floor: number): string {
  const X0 = -600, XW = W + 1200;
  let h = `<rect x="${X0}" y="-600" width="${XW}" height="${floor + 600}" fill="#f3e2c4"/>`;
  for (let x = X0; x < W + 600; x += 32) h += `<rect x="${x}" y="-600" width="12" height="${floor + 600}" fill="#eed8b3"/>`;
  // wainscot
  const wy = floor - 56;
  h += `<rect x="${X0}" y="${wy}" width="${XW}" height="56" fill="${P.woodDark}"/><rect x="${X0}" y="${wy}" width="${XW}" height="6" fill="${P.ink}"/><rect x="${X0}" y="${wy + 6}" width="${XW}" height="4" fill="${P.wood}"/>`;
  for (let x = X0 + 20; x < W + 600; x += 64) h += `<rect x="${x}" y="${wy + 18}" width="44" height="28" fill="${P.wood}" opacity=".55"/>`;
  // windows and a bowl shelf
  const wide = W > 600;
  const wins = wide ? [W * 0.3 - 60, W * 0.62 - 60] : [W * 0.5 - 52];
  for (const x of wins) h += shopWindow(Math.round(x / 4) * 4, 28, wide ? 120 : 104, wide ? 96 : 76);
  if (wide) {
    const sx = Math.round((W * 0.46 - 50) / 4) * 4;
    h += sprite(BOWL, BOWL_PAL, sx + 4, 76, 3) + sprite(BOWL, BOWL_PAL, sx + 54, 76, 3);
    h += `<rect x="${sx - 8}" y="94" width="116" height="8" fill="${P.ink}"/><rect x="${sx - 6}" y="96" width="112" height="4" fill="${P.woodLight}"/>`;
  }
  // lanterns
  const lx = wide ? [W * 0.2, W * 0.46, W * 0.78] : [W * 0.3, W * 0.72];
  for (const x of lx) {
    const px = Math.round(x / 4) * 4;
    h += `<rect x="${px + 14}" y="-600" width="4" height="${600 + 4}" fill="${P.ink}"/>` + sprite(LANTERN, { O: P.ink, R: P.red, r: P.redDark, Y: P.gold }, px, 4, 4);
  }
  // floor: low-contrast tiles so wires and crates stay readable
  h += `<rect x="${X0}" y="${floor}" width="${XW}" height="${H - floor + 600}" fill="#ead0a8"/>`;
  for (let y = floor, r = 0; y < H; y += 32, r++) for (let x = X0 + (r % 2) * 32; x < W + 600; x += 64) h += `<rect x="${x}" y="${y}" width="32" height="32" fill="#e3c69b"/>`;
  h += `<rect x="${X0}" y="${floor}" width="${XW}" height="6" fill="${P.ink}"/><rect x="${X0}" y="${floor + 6}" width="${XW}" height="6" fill="${P.ink}" opacity=".18"/>`;
  return h;
}

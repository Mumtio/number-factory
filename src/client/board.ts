/*
 * The wiring board: an SVG play mat with a pantry shelf. Blocks come off the
 * shelf by dragging, dots are wired by dragging, wires are cut by tapping.
 * Two layouts share one coordinate model: wide for tablets and desktops,
 * tall for phones.
 */
import { blockDef, simulate, type Graph, type GraphNode, type Puzzle, type SimResult, type Wire } from '../shared/engine';
import { sfx } from './sound';
import { P, coin, customerArt, interior, pbox, ptext, stallArt, textWidth, tint } from './pixel';

const SVGNS = 'http://www.w3.org/2000/svg';
const INK = P.ink;

type Layout = {
  /** Where the sky ends and the boardwalk starts. */
  ground: number;
  W: number;
  playH: number;
  src: [number, number];
  out: [number, number];
  cx0: number;
  cx1: number;
  cy0: number;
  cy1: number;
  hit: number;
  snap: number;
};
const WIDE: Layout = { ground: 214, W: 960, playH: 466, src: [44, 150], out: [790, 150], cx0: 168, cx1: 676, cy0: 20, cy1: 380, hit: 18, snap: 34 };
const TALL: Layout = { ground: 150, W: 480, playH: 440, src: [14, 40], out: [340, 262], cx0: 14, cx1: 374, cy0: 16, cy1: 340, hit: 26, snap: 46 };

type Node = GraphNode & { x: number; y: number };
type W = Wire & { id: string };
type Drag =
  | { kind: 'wire'; from: { n: string; p: string }; x: number; y: number; hot: string | null }
  | { kind: 'node'; id: string; dx: number; dy: number; over: boolean; moved: boolean; isNew: boolean; sx: number; sy: number };

export type OutState = 'idle' | 'win' | 'wrong';
/** What the guide is pointing at: a pantry slot, the cat's dot, the customer's bowl, a block's out dot (chain), a check's red or green dot, or COOK. */
export type Coach = 'shelf' | 'shelf1' | 'source' | 'basket' | 'chain' | 'yes' | 'no' | 'cook' | null;

export type BoardHooks = {
  say: (text: string) => void;
  onEdit: () => void;
  isTrash: (clientX: number, clientY: number) => boolean;
  setTrashHot: (on: boolean) => void;
};

export type CookOutcome = { res: SimResult; path: string[] };

export function createBoard(svg: SVGSVGElement, wrap: HTMLElement, hooks: BoardHooks) {
  svg.innerHTML =
    '<g class="gScene"></g><g class="gTray"></g><g class="gWires"></g><g class="gNodes"></g><g class="gDrag"></g><g class="gFx"></g>';
  svg.setAttribute('shape-rendering', 'crispEdges');
  const q = <T extends Element>(s: string): T => {
    const el = svg.querySelector<T>(s);
    if (!el) throw new Error('missing ' + s);
    return el;
  };
  const gScene = q<SVGGElement>('.gScene');
  let sceneFor = '';
  const gTray = q<SVGGElement>('.gTray');
  const gWires = q<SVGGElement>('.gWires');
  const gNodes = q<SVGGElement>('.gNodes');
  const gDrag = q<SVGGElement>('.gDrag');
  const gFx = q<SVGGElement>('.gFx');

  let L: Layout = WIDE;
  let level: Puzzle | null = null;
  let nodes: Node[] = [];
  let wires: W[] = [];
  let seq = 1;
  let drag: Drag | null = null;
  let running = false;
  let runToken = 0;
  let outState: OutState = 'idle';
  let coach: Coach = null;
  let locked = false;
  let lastTap = { id: '', t: 0 };

  const isBlock = (n: GraphNode) => n.type !== 'source' && n.type !== 'output';
  const blockCount = () => nodes.filter(isBlock).length;
  const byId = (id: string): Node => {
    const n = nodes.find((m) => m.id === id);
    if (!n) throw new Error('no node ' + id);
    return n;
  };
  const lv = (): Puzzle => {
    if (!level) throw new Error('no level');
    return level;
  };

  function portPos(n: Node, port: string) {
    if (n.type === 'source') return { x: n.x + 108, y: n.y + 112 };
    if (n.type === 'output') return { x: n.x - 2, y: n.y + 90 };
    if (port === 'in') return { x: n.x - 2, y: n.y + 40 };
    if (port === 'no') return { x: n.x + 46, y: n.y + 80 };
    return { x: n.x + 94, y: n.y + 40 };
  }
  function wirePath(a: { x: number; y: number }, b: { x: number; y: number }, outPort: string) {
    const d = Math.max(60, Math.abs(b.x - a.x) * 0.4);
    const sx = outPort === 'no' ? 0 : d;
    const sy = outPort === 'no' ? 90 : 0;
    return `M${a.x} ${a.y} C${a.x + sx} ${a.y + sy}, ${b.x - d} ${b.y}, ${b.x} ${b.y}`;
  }
  const wireColor = (p: string) => (p === 'yes' ? '#b5e2c0' : p === 'no' ? '#f3c3ca' : '#fbeccb');
  const portFill = (kind: string, p: string) => (kind === 'in' ? P.cream : p === 'yes' ? P.green : p === 'no' ? P.pink : P.noodle);

  /* ---------- art ---------- */
  /** A noodle crate: stepped box, lid seam, the operation in bitmap type, its name underneath. */
  function blockSVG(type: string) {
    const d = blockDef(type);
    const s = textWidth(d.label, 4) <= 72 ? 4 : 3;
    return (
      '<g class="blk">' +
      pbox(0, 0, 92, 72, d.color, { hi: tint(d.color, 0.45), lo: tint(d.color, -0.18), drop: true }) +
      `<rect x="4" y="14" width="84" height="4" fill="${tint(d.color, -0.22)}"/>` +
      `<rect x="10" y="7" width="4" height="4" fill="${tint(d.color, -0.4)}"/><rect x="78" y="7" width="4" height="4" fill="${tint(d.color, -0.4)}"/>` +
      ptext(d.label, 46, 24, s, INK, 'middle') +
      `<text x="46" y="64" text-anchor="middle" class="blk-cap">${d.cap}</text></g>`
    );
  }
  function portArt(kind: string, p: string) {
    return `<rect x="-9" y="-9" width="18" height="18" fill="${INK}"/><rect x="-6" y="-6" width="12" height="12" fill="${portFill(kind, p)}"/><rect x="-6" y="-6" width="12" height="3" fill="#fff" opacity=".55"/>`;
  }
  function decor(type: string) {
    const d = blockDef(type);
    let h = `<g transform="translate(-2 40)">${portArt('in', '')}</g>`;
    h += `<g transform="translate(94 40)">${portArt('out', d.outs.length === 1 ? 'out' : 'yes')}</g>`;
    if (d.outs.length === 2) h += `<g transform="translate(46 80)">${portArt('out', 'no')}</g>`;
    return h;
  }
  const catMachineSVG = () => stallArt(String(lv().source), true);
  const basketSVG = () => `<g class="serve${outState === 'wrong' ? ' is-wrong' : ''}">${customerArt(String(lv().target), outState === 'win' ? 'win' : outState === 'wrong' ? 'wrong' : 'idle')}</g>`;
  const bodySVG = (n: Node) => (n.type === 'source' ? catMachineSVG() : n.type === 'output' ? basketSVG() : blockSVG(n.type));

  /* ---------- shelf ---------- */
  function shelfInfo() {
    const n = lv().blocks.length;
    if (L === WIDE) {
      const per = n;
      return { top: L.playH, header: 0, rows: 1, per, H: L.playH + 134 };
    }
    const per = n <= 4 ? n : 3;
    const rows = Math.ceil(n / per);
    return { top: L.playH, header: 46, rows, per, H: L.playH + 46 + rows * 134 };
  }
  type Shelf = ReturnType<typeof shelfInfo>;
  function slotPos(i: number, info: Shelf) {
    const n = lv().blocks.length;
    if (L === WIDE) {
      const gap = n >= 5 ? 118 : 140;
      return { x: 236 + i * gap, ry: info.top };
    }
    const row = Math.floor(i / info.per);
    const inRow = Math.min(info.per, n - row * info.per);
    const col = i % info.per;
    const gap = info.per === 4 ? 22 : 34;
    const rowW = inRow * 92 + (inRow - 1) * gap;
    return { x: (L.W - rowW) / 2 + col * (92 + gap), ry: info.top + info.header + row * 134 };
  }
  function renderScene() {
    const key = `${L.W}x${L.playH}`;
    if (key === sceneFor) return;
    sceneFor = key;
    gScene.innerHTML = interior(L.W, L.playH, L.ground);
  }
  function renderTray() {
    const p = lv();
    const info = shelfInfo();
    const left = p.limit - blockCount();
    svg.setAttribute('viewBox', `0 0 ${L.W} ${info.H}`);
    svg.classList.toggle('tall', L === TALL);
    renderScene();
    let h = `<rect x="-600" y="${info.top}" width="${L.W + 1200}" height="${info.H - info.top + 600}" fill="${P.wall}"/>`;
    for (let x = -600 + 24; x < L.W + 600; x += 48) h += `<rect x="${x}" y="${info.top}" width="3" height="${info.H - info.top + 600}" fill="${P.wallLine}"/>`;
    h += `<rect x="-600" y="${info.top}" width="${L.W + 1200}" height="6" fill="${INK}"/>`;
    // Coins wrap in rows of four so a big purse never runs into the shelf.
    const perRow = L === WIDE ? 4 : p.limit;
    const coinRows = Math.ceil(p.limit / perRow);
    const coins = (x: number, y: number) => {
      let c = '';
      for (let i = 0; i < p.limit; i++) c += coin(x + (i % perRow) * 30, y + Math.floor(i / perRow) * 28, 3, i < left);
      return c;
    };
    // A snug chip: label, then the number, even padding on both sides.
    const par = (x: number, y: number) => {
      const nw = textWidth(String(p.par), 2);
      const w = 14 + 30 + 8 + nw + 14;
      return pbox(x, y, w, 30, P.cream) + `<text x="${x + 14}" y="${y + 21}" class="shelf-c">PAR</text>` + ptext(String(p.par), x + 14 + 30 + 8, y + 8, 2, INK);
    };
    if (L === WIDE) {
      h += `<text x="28" y="${info.top + 36}" class="shelf-h">PANTRY</text>`;
      h += par(104, info.top + 14);
      h += coins(28, info.top + 60 + (coinRows === 1 ? 10 : 0));
    } else {
      h += `<text x="16" y="${info.top + 30}" class="shelf-h">PANTRY</text>`;
      h += coins(L.W - 16 - p.limit * 30 + 6, info.top + 12);
      h += par(124, info.top + 9);
    }
    for (let r = 0; r < info.rows; r++) {
      const ry = L === WIDE ? info.top : info.top + info.header + r * 134;
      const x0 = L === WIDE ? 214 : 0;
      h +=
        `<rect x="${x0}" y="${ry + 92}" width="${L.W - x0}" height="4" fill="${INK}"/>` +
        `<rect x="${x0}" y="${ry + 96}" width="${L.W - x0}" height="14" fill="${P.shelf}"/><rect x="${x0}" y="${ry + 96}" width="${L.W - x0}" height="4" fill="${P.shelfLight}"/>` +
        `<rect x="${x0}" y="${ry + 110}" width="${L.W - x0}" height="6" fill="${INK}" opacity=".25"/>`;
    }
    p.blocks.forEach((t, i) => {
      const s = slotPos(i, info);
      const c = (coach === 'shelf' && i === 0) || (coach === 'shelf1' && i === 1) ? ' coach' : '';
      h +=
        `<g class="slot${left <= 0 ? ' full' : ''}${c}" data-slot="${t}" transform="translate(${s.x} ${s.ry + 18})" role="button" aria-label="${blockDef(t).cap} block ${blockDef(t).label}">` +
        `<rect x="-14" y="-18" width="120" height="108" fill="transparent"/>${blockSVG(t)}${decor(t)}</g>`;
    });
    gTray.innerHTML = h;
  }
  function renderWires() {
    gWires.innerHTML = wires
      .map((w) => {
        const a = portPos(byId(w.from.n), w.from.p);
        const b = portPos(byId(w.to), 'in');
        const d = wirePath(a, b, w.from.p);
        return (
          `<g class="wire" data-wire="${w.id}"><path d="${d}" stroke="${INK}" stroke-width="11" fill="none" stroke-linecap="square" shape-rendering="auto"/>` +
          `<path class="inner" d="${d}" stroke="${wireColor(w.from.p)}" stroke-width="5" fill="none" stroke-linecap="square" shape-rendering="auto"/>` +
          `<path d="${d}" stroke="transparent" stroke-width="${L === TALL ? 30 : 24}" fill="none"/></g>`
        );
      })
      .join('');
  }
  function portSVG(id: string, port: string, kind: string, p: { x: number; y: number }) {
    const hot = drag && drag.kind === 'wire' && drag.hot === id && kind === 'in' ? ' hot' : '';
    const node = nodes.find((n) => n.id === id);
    const plain = !!node && isBlock(node) && blockDef(node.type).outs.length === 1;
    const c =
      (coach === 'source' && id === 'src') ||
      (coach === 'basket' && id === 'out' && kind === 'in') ||
      (coach === 'chain' && plain && kind === 'out') ||
      ((coach === 'yes' || coach === 'no') && kind === 'out' && port === coach)
        ? ' coach'
        : '';
    return (
      `<g class="port ${kind}${hot}${c}" data-node="${id}" data-port="${port}" data-kind="${kind}" transform="translate(${p.x} ${p.y})">` +
      `<circle r="${L.hit}" fill="transparent"/><rect class="ring" x="-11" y="-11" width="22" height="22" fill="none" stroke="${P.red}" stroke-width="4"/><g class="dot">${portArt(kind, port)}</g></g>`
    );
  }
  function renderNodes() {
    let h = '';
    for (const n of nodes) {
      const doomed = drag && drag.kind === 'node' && drag.id === n.id && drag.over ? ' doomed' : '';
      h += `<g class="node ${isBlock(n) ? 'blk-node' : 'fixed'}${doomed}" data-body="${n.id}" transform="translate(${n.x} ${n.y})">${bodySVG(n)}</g>`;
    }
    for (const n of nodes) {
      if (n.type === 'output' || isBlock(n)) h += portSVG(n.id, 'in', 'in', portPos(n, 'in'));
      if (n.type === 'source') h += portSVG(n.id, 'out', 'out', portPos(n, 'out'));
      else if (isBlock(n)) for (const o of blockDef(n.type).outs) h += portSVG(n.id, o, 'out', portPos(n, o));
    }
    gNodes.innerHTML = h;
  }
  function renderDrag() {
    if (drag && drag.kind === 'wire') {
      const a = portPos(byId(drag.from.n), drag.from.p);
      const b = drag.hot ? portPos(byId(drag.hot), 'in') : { x: drag.x, y: drag.y };
      gDrag.innerHTML = `<path d="${wirePath(a, b, drag.from.p)}" stroke="${INK}" stroke-width="5" stroke-dasharray="6 8" fill="none" shape-rendering="auto"/>`;
    } else gDrag.innerHTML = '';
  }
  function render() {
    if (!level) return;
    renderTray();
    renderWires();
    renderNodes();
    renderDrag();
  }

  /* ---------- layout ---------- */
  function placeFixed() {
    for (const n of nodes) {
      if (n.type === 'source') [n.x, n.y] = L.src;
      else if (n.type === 'output') [n.x, n.y] = L.out;
    }
  }
  function clampNode(n: Node) {
    n.x = Math.max(L.cx0, Math.min(L.cx1, n.x));
    n.y = Math.max(L.cy0, Math.min(L.cy1, n.y));
  }
  function avoidFixed(n: Node) {
    clampNode(n);
    for (const f of nodes) {
      if (isBlock(f)) continue;
      const r = f.type === 'source' ? { x0: f.x - 14, y0: f.y - 44, x1: f.x + 130, y1: f.y + 158 } : { x0: f.x - 28, y0: f.y - 104, x1: f.x + 150, y1: f.y + 132 };
      const bx0 = n.x - 6, by0 = n.y - 12, bx1 = n.x + 98, by1 = n.y + 88;
      if (Math.min(bx1, r.x1) - Math.max(bx0, r.x0) > 0 && Math.min(by1, r.y1) - Math.max(by0, r.y0) > 0) {
        const c = [[r.x0 - bx1, 0], [r.x1 - bx0, 0], [0, r.y0 - by1], [0, r.y1 - by0]].sort((a, b) => Math.abs((a[0] ?? 0) + (a[1] ?? 0)) - Math.abs((b[0] ?? 0) + (b[1] ?? 0)))[0] ?? [0, 0];
        n.x += c[0] ?? 0;
        n.y += c[1] ?? 0;
      }
    }
    clampNode(n);
  }
  function applyLayout(next: Layout) {
    if (next === L) return;
    const old = L;
    L = next;
    placeFixed();
    for (const n of nodes.filter(isBlock)) {
      const fx = (n.x - old.cx0) / (old.cx1 - old.cx0);
      const fy = (n.y - old.cy0) / (old.cy1 - old.cy0);
      n.x = L.cx0 + fx * (L.cx1 - L.cx0);
      n.y = L.cy0 + fy * (L.cy1 - L.cy0);
      avoidFixed(n);
    }
    gFx.innerHTML = '';
    render();
  }
  function pickLayout() {
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (!w || !h) return;
    // Pick whichever layout draws the board bigger in the space we have.
    const shelfRows = level && level.blocks.length > 4 ? 2 : 1;
    const wideScale = Math.min(w / 960, h / 600);
    const tallScale = Math.min(w / 480, h / (440 + 46 + shelfRows * 134));
    applyLayout(tallScale > wideScale * 1.08 ? TALL : WIDE);
  }
  new ResizeObserver(pickLayout).observe(wrap);

  /* ---------- pointer handling ---------- */
  function pt(e: { clientX: number; clientY: number }) {
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const m = svg.getScreenCTM();
    return m ? p.matrixTransform(m.inverse()) : p;
  }
  function removeNode(id: string) {
    nodes = nodes.filter((n) => n.id !== id);
    wires = wires.filter((w) => w.from.n !== id && w.to !== id);
  }
  function edited() {
    outState = 'idle';
    hooks.onEdit();
  }

  svg.addEventListener('pointerdown', (e) => {
    if (running || locked || !level || e.button !== 0) return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    const portEl = t.closest<SVGGElement>('[data-port]');
    const slot = t.closest<SVGGElement>('[data-slot]');
    const body = t.closest<SVGGElement>('[data-body]');
    const p = pt(e);
    if (portEl && portEl.dataset.kind === 'out' && portEl.dataset.node && portEl.dataset.port) {
      e.preventDefault();
      outState = 'idle';
      drag = { kind: 'wire', from: { n: portEl.dataset.node, p: portEl.dataset.port }, x: p.x, y: p.y, hot: null };
      sfx('pick');
      render();
    } else if (slot && slot.dataset.slot) {
      e.preventDefault();
      if (blockCount() >= level.limit) {
        hooks.say('Out of coins. Drag a block back to the pantry first.');
        sfx('nope');
        return;
      }
      outState = 'idle';
      const n: Node = { id: 'n' + seq++, type: slot.dataset.slot, x: p.x - 46, y: p.y - 36 };
      nodes.push(n);
      drag = { kind: 'node', id: n.id, dx: 46, dy: 36, over: false, moved: false, isNew: true, sx: p.x, sy: p.y };
      sfx('pick');
      render();
    } else if (body && body.dataset.body) {
      const n = byId(body.dataset.body);
      if (!isBlock(n)) return;
      e.preventDefault();
      outState = 'idle';
      nodes = nodes.filter((m) => m.id !== n.id);
      nodes.push(n);
      drag = { kind: 'node', id: n.id, dx: p.x - n.x, dy: p.y - n.y, over: false, moved: false, isNew: false, sx: p.x, sy: p.y };
      render();
    }
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = pt(e);
    if (drag.kind === 'node') {
      const n = byId(drag.id);
      n.x = p.x - drag.dx;
      n.y = p.y - drag.dy;
      if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 5) drag.moved = true;
      const trash = hooks.isTrash(e.clientX, e.clientY);
      hooks.setTrashHot(trash);
      drag.over = trash || p.y > L.playH - 6;
    } else {
      drag.x = p.x;
      drag.y = p.y;
      drag.hot = null;
      let best = L.snap;
      for (const n of nodes) {
        if (n.id === 'src' || n.id === drag.from.n) continue;
        const qd = portPos(n, 'in');
        const d = Math.hypot(qd.x - p.x, qd.y - p.y);
        if (d < best) {
          best = d;
          drag.hot = n.id;
        }
      }
      // Dropping on a block's body also counts as its input.
      if (!drag.hot) {
        for (const n of nodes) {
          if (!isBlock(n) && n.type !== 'output') continue;
          if (n.id === drag.from.n) continue;
          const inBody = n.type === 'output' ? p.x > n.x && p.x < n.x + 132 && p.y > n.y - 84 && p.y < n.y + 124 : p.x > n.x && p.x < n.x + 92 && p.y > n.y && p.y < n.y + 72;
          if (inBody) drag.hot = n.id;
        }
      }
    }
    render();
  });
  function endDrag() {
    if (!drag) return;
    const d = drag;
    drag = null;
    hooks.setTrashHot(false);
    if (d.kind === 'wire') {
      if (d.hot) {
        wires = wires.filter((w) => !(w.from.n === d.from.n && w.from.p === d.from.p));
        wires.push({ id: 'w' + seq++, from: d.from, to: d.hot });
        sfx('snap');
        edited();
      }
    } else {
      const n = byId(d.id);
      if (d.over) {
        removeNode(d.id);
        sfx('trash');
      } else {
        avoidFixed(n);
        if (d.isNew) sfx('drop');
        if (!d.moved && !d.isNew) {
          const now = Date.now();
          if (lastTap.id === d.id && now - lastTap.t < 400) {
            removeNode(d.id);
            sfx('trash');
            lastTap = { id: '', t: 0 };
          } else lastTap = { id: d.id, t: now };
        }
      }
      edited();
    }
    render();
  }
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
  svg.addEventListener('click', (e) => {
    if (running || locked) return;
    const t = e.target;
    if (!(t instanceof Element)) return;
    const w = t.closest<SVGGElement>('[data-wire]');
    if (!w) return;
    wires = wires.filter((x) => x.id !== w.dataset.wire);
    sfx('snip');
    edited();
    render();
  });

  /* ---------- running ---------- */
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const fast = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tokenMarkup(v: number) {
    const t = String(v);
    const w = Math.max(32, textWidth(t, 3) + 16);
    return pbox(-w / 2, -16, w, 32, P.noodle, { hi: P.goldLight, lo: P.goldDark }) + ptext(t, 0, -10, 3, INK, 'middle');
  }
  function pop(x: number, y: number, text: string, mark?: 'yes' | 'no') {
    const g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('transform', `translate(${Math.round(x)} ${Math.round(y)})`);
    const w = textWidth(text, 3) + 16 + (mark ? 20 : 0);
    const fill = mark === 'yes' ? '#d8efdd' : mark === 'no' ? '#f6dade' : P.cream;
    const dot = mark ? `<rect x="${w / 2 - 22}" y="-8" width="12" height="12" fill="${mark === 'yes' ? P.green : P.pink}" stroke="${INK}" stroke-width="2"/>` : '';
    g.innerHTML = `<g class="pop">${pbox(-w / 2, -16, w, 32, fill)}${ptext(text, mark ? -10 : 0, -10, 3, INK, 'middle')}${dot}</g>`;
    gFx.appendChild(g);
    setTimeout(() => g.remove(), 1200);
  }
  function flashNode(id: string) {
    const el = gNodes.querySelector(`[data-body="${id}"]`);
    if (el) {
      el.classList.add('pulse');
      setTimeout(() => el.classList.remove('pulse'), 500);
    }
  }
  function lightPort(id: string, port: string) {
    const el = gNodes.querySelector(`[data-node="${id}"][data-port="${port}"]`);
    if (el) {
      el.classList.add('on');
      setTimeout(() => el.classList.remove('on'), 900);
    }
  }
  async function playMove(wireId: string, value: number, my: number, speed: number) {
    const w = wires.find((x) => x.id === wireId);
    if (!w) return my === runToken;
    const a = portPos(byId(w.from.n), w.from.p);
    const b = portPos(byId(w.to), 'in');
    const path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('d', wirePath(a, b, w.from.p));
    path.setAttribute('fill', 'none');
    gFx.appendChild(path);
    const len = path.getTotalLength();
    const dur = Math.max(200, (len / 0.42) * (L === TALL ? 0.7 : 1)) / speed;
    const tok = document.createElementNS(SVGNS, 'g');
    tok.innerHTML = tokenMarkup(value);
    gFx.appendChild(tok);
    const wEl = gWires.querySelector(`[data-wire="${w.id}"]`);
    wEl?.classList.add('live');
    const t0 = performance.now();
    const ok = await new Promise<boolean>((res) => {
      const tick = (now: number) => {
        if (my !== runToken) return res(false);
        const t = Math.min(1, (now - t0) / dur);
        const p = path.getPointAtLength(len * t);
        tok.setAttribute('transform', `translate(${p.x} ${p.y})`);
        if (t < 1) requestAnimationFrame(tick);
        else res(true);
      };
      tick(t0);
    });
    wEl?.classList.remove('live');
    path.remove();
    tok.remove();
    return ok;
  }

  async function cook(): Promise<CookOutcome | null> {
    if (!level) return null;
    const my = ++runToken;
    outState = 'idle';
    gFx.innerHTML = '';
    running = true;
    render();
    const res = simulate(nodes, wires, level.source, level.target);
    const path: string[] = [];
    let speed = fast() ? 4 : 1;
    let moves = 0;
    for (const ev of res.events) {
      if (ev.k === 'move') {
        // Long loops speed up so a 40-step recipe does not drag on.
        moves++;
        if (moves > 6) speed = Math.min(speed * 1.18, 5);
        if (!(await playMove(ev.wire, ev.value, my, speed))) return null;
      } else if (ev.k === 'process') {
        const n = byId(ev.node);
        const d = blockDef(n.type);
        path.push(n.type);
        flashNode(n.id);
        const check = d.outs.length === 2 ? (ev.port === 'yes' ? 'yes' : 'no') : undefined;
        if (check) lightPort(n.id, ev.port);
        sfx('blip', Math.min(ev.value, 999));
        pop(n.x + 46, n.y - 18, String(ev.value), check);
        await sleep(300 / speed);
        if (my !== runToken) return null;
      }
    }
    if (my !== runToken) return null;
    running = false;
    if (res.status === 'win') {
      outState = 'win';
      render();
    } else if (res.status === 'wrong') {
      outState = 'wrong';
      render();
    } else if (res.status === 'spill' && res.at && res.port) {
      const p = portPos(byId(res.at), res.port);
      const g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('transform', `translate(${p.x} ${p.y})`);
      g.innerHTML = `<g class="fall">${tokenMarkup(res.value)}</g>`;
      gFx.appendChild(g);
      gNodes.querySelector(`[data-node="${res.at}"][data-port="${res.port}"]`)?.classList.add('bad');
    } else {
      const f = document.createElementNS(SVGNS, 'rect');
      f.setAttribute('width', String(L.W));
      f.setAttribute('height', String(L.playH));
      f.setAttribute('fill', P.pink);
      f.setAttribute('class', 'boil');
      gFx.appendChild(f);
    }
    return { res, path };
  }

  return {
    load(p: Puzzle, saved?: Graph | null) {
      runToken++;
      running = false;
      gFx.innerHTML = '';
      level = p;
      nodes = [
        { id: 'src', type: 'source', x: 0, y: 0 },
        { id: 'out', type: 'output', x: 0, y: 0 },
      ];
      wires = [];
      outState = 'idle';
      drag = null;
      if (saved) {
        // Fresh ids: saved ids never reach the markup.
        const idMap = new Map<string, string>([['src', 'src'], ['out', 'out']]);
        saved.nodes.forEach((n, i) => {
          if (n.type === 'source' || n.type === 'output' || !p.blocks.includes(n.type)) return;
          const id = 'n' + (1000 + i);
          idMap.set(n.id, id);
          nodes.push({ id, type: n.type, x: Number(n.x) || L.cx0, y: Number(n.y) || L.cy0 });
        });
        const ports = new Set(['out', 'yes', 'no']);
        saved.wires.forEach((w, i) => {
          const from = idMap.get(w.from.n);
          const to = idMap.get(w.to);
          if (from && to && to !== 'src' && ports.has(w.from.p)) wires.push({ id: 'w' + (1000 + i), from: { n: from, p: w.from.p }, to });
        });
        seq = 2000;
      }
      placeFixed();
      pickLayout();
      for (const n of nodes.filter(isBlock)) avoidFixed(n);
      render();
    },
    cook,
    stop() {
      runToken++;
      running = false;
      gFx.innerHTML = '';
      render();
    },
    clear() {
      nodes = nodes.filter((n) => !isBlock(n));
      wires = [];
      gFx.innerHTML = '';
      edited();
      render();
    },
    graph(): Graph {
      return {
        nodes: nodes.map((n) => ({ id: n.id, type: n.type, x: Math.round(n.x), y: Math.round(n.y) })),
        wires: wires.map((w) => ({ from: { ...w.from }, to: w.to })),
      };
    },
    blockCount,
    isRunning: () => running,
    setOut(s: OutState) {
      outState = s;
      render();
    },
    setLocked(v: boolean) {
      locked = v;
    },
    setCoach(c: Coach) {
      if (c === coach) return;
      coach = c;
      render();
    },
    /** Where the player is in building a machine, for the first-time coach. */
    progress(): Coach {
      if (blockCount() === 0) return 'shelf';
      if (!wires.some((w) => w.from.n === 'src')) return 'source';
      if (!wires.some((w) => w.to === 'out')) return 'basket';
      return 'cook';
    },
  };
}

export type Board = ReturnType<typeof createBoard>;

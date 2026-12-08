import './style.css';
import { canRunAsUser, navigateTo, showLoginPrompt, showShareSheet, showToast } from '@devvit/web/client';
import type {
  ActionResponse,
  BoardResponse,
  Chef,
  HintResponse,
  InitResponse,
  Me,
  MyDay,
  PublicPuzzle,
  Stats,
  SubmitResponse,
} from '../shared/api';
import { blockDef, blockHelp, stars, type Puzzle } from '../shared/engine';
import { buildLevel, CUSTOM_BASE, findPar, draftProblem, KINDS, MAX_BLOCKS, type LevelDraft } from '../shared/levels';
import { PRACTICE } from '../shared/practice';
import { clock } from '../shared/time';
import { blockSwatch, helpIcon, icon } from './icons';
import { picCheck, picCook, picCut, picDrag, picWire } from './helpart';
import { startMusic, stopMusic } from './music';
import { createBoard, type Coach, type CookOutcome } from './board';
import { isMuted, setMuted, sfx } from './sound';

/* ---------- elements ---------- */
const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error('missing #' + id);
  return el;
};
const $b = (id: string): HTMLButtonElement => {
  const el = document.getElementById(id);
  if (!(el instanceof HTMLButtonElement)) throw new Error('missing button #' + id);
  return el;
};
const svg = document.querySelector<SVGSVGElement>('#board');
if (!svg) throw new Error('missing board');
const wrap = $('boardwrap');
const statusEl = $('status');
const cookBtn = $b('cook');
const trashBtn = $b('trash');
const hintBtn = $b('hint');
const muteBtn = $b('mute');
const helpBtn = $b('help');
const orderLbl = $('orderLbl');
const dishEl = $('dish');
const chipsEl = $('chips');
const dialog = $('dialog');
const dlgTitle = $('dlgTitle');
const dlgText = $('dlgText');
const dlgBtns = $('dlgBtns');
const sheet = $('sheet');

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      // private mode: progress lasts for this visit only
    }
  },
};

/* ---------- state ---------- */
type Mode = 'daily' | 'practice' | 'test';
let mode: Mode = 'daily';
/** When the kitchen opened, for the clock in the header. The server keeps the official time. */
/** When the player first touched the kitchen, for the clock. Null until then. The server keeps the official time. */
let openedAt: number | null = null;
const sinceStart = () => (openedAt === null ? 0 : Date.now() - openedAt);
/** The level being made in the level maker, and its playable form while testing. */
let draft: LevelDraft = { name: '', source: 3, target: 21, blocks: ['add1', 'mul2', 'sq'], limit: 4 };
let testPuzzle: Puzzle | null = null;
let init: InitResponse | null = null;
let me: Me | null = null;
let stats: Stats | null = null;
let top: Chef[] = [];
let rank: number | null = null;
let practiceIdx = 0;
const practiceDone: boolean[] = (() => {
  try {
    const v: unknown = JSON.parse(store.get('nnc-done-v2') ?? '[]');
    return Array.isArray(v) ? v.map(Boolean) : [];
  } catch {
    return [];
  }
})();
let coachOn = false;
/** Practice lesson 2: the player must cut the preset wire first. */
let cutting = false;
/** A one-off warning is showing; the next edit replaces it. */
let staleNote = false;
let hint: string[] | null = null;
let cooking = false;
let failures = 0;
let nextAt = 0;

const board = createBoard(svg, wrap, {
  say,
  onEdit,
  isTrash(x, y) {
    const r = trashBtn.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  },
  setTrashHot(on) {
    trashBtn.classList.toggle('hot', on);
  },
});

function current(): Puzzle | PublicPuzzle {
  if (mode === 'practice') return PRACTICE[practiceIdx] ?? PRACTICE[0]!;
  if (mode === 'test' && testPuzzle) return testPuzzle;
  if (!init) throw new Error('not loaded');
  return init.puzzle;
}

/* ---------- api ---------- */
async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    const err: unknown = await res.json().catch(() => ({}));
    const msg = typeof err === 'object' && err && 'message' in err && typeof err.message === 'string' ? err.message : 'Something went wrong.';
    throw new Error(msg);
  }
  const data: T = await res.json();
  return data;
}

/* ---------- messages ---------- */
function say(text: string) {
  statusEl.textContent = text;
}
type DlgBtn = { label: string; cls?: string; run: (e: Event) => void };
function showDialog(kind: 'ok' | 'err', title: string, text: string, btns: DlgBtn[] = [{ label: 'OK', run: hideDialog }]) {
  dialog.className = 'dialog ' + kind;
  dlgTitle.textContent = title;
  dlgText.textContent = text;
  dlgText.hidden = !text;
  dlgBtns.innerHTML = '';
  for (const b of btns) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn ' + (b.cls ?? 'sky');
    el.textContent = b.label;
    el.addEventListener('click', b.run);
    dlgBtns.appendChild(el);
  }
  dialog.hidden = false;
  dlgBtns.querySelector('button')?.focus({ preventScroll: true });
}
function hideDialog() {
  dialog.hidden = true;
}

/* ---------- header ---------- */
function renderMute() {
  muteBtn.innerHTML = icon(isMuted() ? 'soundOff' : 'soundOn');
  muteBtn.setAttribute('aria-pressed', String(isMuted()));
  muteBtn.setAttribute('aria-label', isMuted() ? 'Sound off' : 'Sound on');
}
muteBtn.addEventListener('click', () => {
  setMuted(!isMuted());
  renderMute();
  sfx('pick');
  if (isMuted()) stopMusic();
  else startMusic();
});
// Browsers only allow sound after a gesture: the music starts on the first tap.
let musicStarted = false;
window.addEventListener('pointerdown', () => { musicStarted = true; if (!isMuted()) startMusic(); }, { once: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopMusic();
  else if (!isMuted() && musicStarted) startMusic();
});

function chip(text: string, hot = false) {
  return `<span class="chip${hot ? ' hot' : ''}">${esc(text)}</span>`;
}
function renderHeader() {
  const p = current();
  if (mode === 'practice') {
    orderLbl.textContent = 'PRACTICE KITCHEN';
    dishEl.textContent = p.name;
    chipsEl.innerHTML =
      '<span class="lvl-tabs">' +
      PRACTICE.map(
        (lv, i) =>
          `<button class="lvl${i === practiceIdx ? ' cur' : ''}${practiceDone[i] ? ' done' : ''}" type="button" data-i="${i}" aria-label="Practice ${i + 1}, ${esc(lv.name)}${practiceDone[i] ? ', finished' : ''}">${i + 1}</button>`
      ).join('') +
      '</span>' +
      (init ? '<button class="btn butter" type="button" data-back="1" style="padding:4px 10px;font-size:12px">Today’s order</button>' : '');
    hintBtn.hidden = true;
    return;
  }
  if (mode === 'test') {
    orderLbl.textContent = 'LEVEL MAKER · TEST RUN';
    dishEl.textContent = p.name || 'Your level';
    chipsEl.innerHTML =
      chip(`par ${p.par}`) +
      '<button class="btn butter" type="button" data-edit="1" style="padding:4px 10px;font-size:12px">Edit</button>' +
      (init ? '<button class="btn paper" type="button" data-back="1" style="padding:4px 10px;font-size:12px">Today’s order</button>' : '');
    hintBtn.hidden = true;
    return;
  }
  if (!init) return;
  const custom = init.author !== null;
  orderLbl.textContent = custom ? `LEVEL BY U/${init.author ?? ''}`.toUpperCase() : `ORDER #${p.day} · ${init.dateLabel.toUpperCase()}`;
  dishEl.textContent = p.name;
  let h = '';
  if (!me?.today) h += `<span class="chip" title="Your time"><span data-clock>${clock(sinceStart())}</span></span>`;
  if (init.rival) h += chip(`beat u/${init.rival.name}: $${init.rival.cost} · ${clock(init.rival.ms)}`, true);
  else if (me && me.streak > 0) h += `<span class="chip hot" title="Day streak">${icon('flame')}${me.streak}</span>`;
  if (stats && stats.cooks > 0) h += chip(`${stats.cooks} cooking`);
  if (!custom && init.puzzle.day < init.todayDay) h += chip('old order');
  chipsEl.innerHTML = h;
  hintBtn.hidden = false;
  hintBtn.disabled = !!(me && me.today && !me.today.hinted && me.today.stars === 3);
}
chipsEl.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const tab = t.closest<HTMLElement>('[data-i]');
  if (tab) loadPractice(Number(tab.dataset.i));
  if (t.closest('[data-back]')) loadDaily();
  if (t.closest('[data-edit]')) openMaker();
});
setInterval(() => {
  const el = chipsEl.querySelector('[data-clock]');
  if (el) el.textContent = clock(sinceStart());
}, 1000);
/** The clock starts on the first touch of the kitchen, on the client and on the server. */
wrap.addEventListener('pointerdown', () => {
  if (mode !== 'daily' || openedAt !== null || !init) return;
  openedAt = Date.now();
  if (me?.username) void call<ActionResponse>('/api/start', {}).catch(() => undefined);
});
$b('make').addEventListener('click', openMaker);

/* ---------- first-time coach ---------- */
const COACH: Record<string, string> = {
  shelf: 'Drag a block onto the mat.',
  source: 'Drag from the cat’s dot to the block.',
  basket: 'Wire the block to the basket.',
  cook: 'Press COOK!',
  cut: 'Tap the wire to cut it.',
};
function onEdit() {
  hideDialog();
  if (cooking) return;
  if (cutting) {
    if (board.graph().wires.some((w) => w.from.n === 'src' && w.to === 'out')) return;
    cutting = false;
    sfx('trash');
  }
  if (staleNote && !coachOn) say(mode === 'practice' ? (PRACTICE[practiceIdx]?.tip ?? '') : goal(current()));
  staleNote = false;
  if (coachOn && PRACTICE[practiceIdx]?.guide === 'loop' && mode === 'practice') {
    const [stage, text] = loopStage();
    board.setCoach(stage === 'cook' ? null : stage);
    cookBtn.classList.toggle('coach', stage === 'cook');
    say(text);
  } else if (coachOn) {
    const stage = board.progress();
    board.setCoach(stage === 'cook' ? null : stage);
    cookBtn.classList.toggle('coach', stage === 'cook');
    if (stage) say(COACH[stage] ?? '');
  }
}
/** The loop lesson: ×2 feeds a >20 check; green goes to the customer, red goes back to ×2. */
function loopStage(): [Coach, string] {
  const g = board.graph();
  const mul = g.nodes.find((n) => n.type === 'mul2');
  const chk = g.nodes.find((n) => n.type === 'gt20');
  const has = (from: string | undefined, p: string, to: string | undefined) => !!from && !!to && g.wires.some((w) => w.from.n === from && w.from.p === p && w.to === to);
  if (!mul) return ['shelf', 'Drag ×2 onto the mat.'];
  if (!chk) return ['shelf1', 'Now drag the >20 check.'];
  if (!has('src', 'out', mul.id)) return ['source', 'Wire the cat to ×2.'];
  if (!has(mul.id, 'out', chk.id)) return ['chain', 'Wire ×2 into the check.'];
  if (!has(chk.id, 'yes', 'out')) return ['yes', 'Green dot means yes. Wire it to the customer.'];
  if (!has(chk.id, 'no', mul.id)) return ['no', 'Red dot means no. Wire it back to ×2.'];
  return ['cook', 'A loop! Press COOK and watch.'];
}
function stopCoach() {
  coachOn = false;
  board.setCoach(null);
  cookBtn.classList.remove('coach');
  store.set('nnc-coached', '1');
}

/* ---------- cooking ---------- */
function setCooking(on: boolean) {
  cooking = on;
  board.setLocked(on);
  const lbl = cookBtn.querySelector('.lbl');
  if (lbl) lbl.textContent = on ? 'STOP' : 'COOK';
  cookBtn.classList.toggle('stop', on);
  trashBtn.disabled = on;
  hintBtn.disabled = on;
}

const nameOf = (id: string, g: ReturnType<typeof board.graph>) => {
  if (id === 'src') return 'The cat machine';
  const n = g.nodes.find((x) => x.id === id);
  return n ? `The ${blockDef(n.type).label} block` : 'A block';
};
const dotOf = (p: string) => (p === 'yes' ? 'green dot' : p === 'no' ? 'red dot' : 'right-hand dot');

async function cook() {
  if (cooking) {
    board.stop();
    setCooking(false);
    say('Stopped.');
    return;
  }
  if (board.blockCount() === 0 && board.progress() === 'shelf') {
    say('The mat is empty. Drag a block from the pantry first.');
    staleNote = true;
    sfx('nope');
    return;
  }
  hideDialog();
  if (coachOn) {
    board.setCoach(null);
    cookBtn.classList.remove('coach');
  }
  setCooking(true);
  say('Cooking…');
  const out = await board.cook();
  setCooking(false);
  if (!out) return;
  await finish(out);
}
cookBtn.addEventListener('click', () => void cook());

async function finish({ res, path }: CookOutcome) {
  const p = current();
  const g = board.graph();
  if (res.status === 'win') {
    sfx('win');
    failures = 0;
    if (coachOn) stopCoach();
    const used = board.blockCount();
    if (mode === 'practice') return practiceWin(used);
    if (mode === 'test') return testWin(used);
    return dailyWin(used, res.steps, path);
  }
  failures++;
  if (res.status === 'wrong') {
    sfx('wrong');
    const diff = res.value - p.target;
    showDialog('err', 'WRONG ORDER', `The customer got ${res.value} but ordered ${p.target}. That is ${Math.abs(diff)} too ${diff > 0 ? 'many' : 'few'}.`);
    say('Rewire and press COOK again.');
  } else if (res.status === 'spill' && res.at && res.port) {
    sfx('spill');
    showDialog('err', 'SPILLED', `${nameOf(res.at, g)} dropped the ${res.value}: its ${dotOf(res.port)} is not wired to anything.`);
    say('Connect that dot and press COOK again.');
  } else {
    sfx('wrong');
    showDialog('err', 'BOILED OVER', 'The loop ran too many times or the number got too big. Give the loop a check that can end it.');
    say('Fix the loop and press COOK again.');
  }
  if (mode === 'daily' && failures === 3 && !hint) say('Stuck? The HINT button shows which blocks the par recipe uses.');
}

/* ---------- practice ---------- */
function loadPractice(i: number) {
  mode = 'practice';
  practiceIdx = Math.max(0, Math.min(PRACTICE.length - 1, i));
  closeSheet();
  hideDialog();
  const p = PRACTICE[practiceIdx] ?? PRACTICE[0]!;
  board.load({ ...p }, p.preset ?? null);
  renderHeader();
  failures = 0;
  cutting = p.guide === 'cut';
  coachOn = p.guide !== null;
  board.setCoach(null);
  cookBtn.classList.remove('coach');
  if (p.guide === 'build' || p.guide === 'loop') onEdit();
  else say(p.tip);
}
function practiceWin(used: number) {
  const p = current();
  practiceDone[practiceIdx] = true;
  store.set('nnc-done-v2', JSON.stringify(practiceDone));
  renderHeader();
  const last = practiceIdx === PRACTICE.length - 1;
  const extra = used <= p.par ? 'Perfect!' : `Made it! Can you use ${p.par}?`;
  const btns: DlgBtn[] = [{ label: 'Again', cls: 'paper', run: hideDialog }];
  if (!last) btns.push({ label: 'Next', cls: 'mint', run: () => loadPractice(practiceIdx + 1) });
  if (init) btns.push({ label: 'Today’s order', cls: 'butter', run: loadDaily });
  showDialog('ok', last ? 'YOU’RE READY!' : 'ORDER UP', extra, btns);
  say(last ? 'Practice done.' : 'Press NEXT.');
}

/** One short line instead of a tip paragraph. */
function goal(p: { source: number; target: number }) {
  return `Turn ${p.source} into ${p.target}.`;
}

/* ---------- daily ---------- */
function loadDaily() {
  if (!init) return loadPractice(0);
  mode = 'daily';
  closeSheet();
  hideDialog();
  const p = init.puzzle;
  openedAt = null;
  board.load({ ...p }, me?.today?.graph ?? null);
  if (me?.today) board.setOut('win');
  renderHeader();
  failures = 0;
  coachOn = !store.get('nnc-coached') && !(me && me.solved > 0);
  if (coachOn) onEdit();
  else if (me?.today) say(`You served this for $${me.today.cost}. Rewire to try for less, or press COOK to watch it again.`);
  else if (hint) say('Par recipe uses: ' + hint.map((t) => blockDef(t).label).join('  ') + '. Order and wiring are up to you.');
  else say(goal(p));
}

async function dailyWin(used: number, steps: number, path: string[]) {
  if (!init) return;
  const p = init.puzzle;
  if (!me?.username) {
    const local: MyDay = { cost: used, steps, stars: stars(used, p.par), hinted: !!hint, path, ms: sinceStart() };
    say('Served! Log in to save your bowl and start a streak.');
    openResult(local, { improved: true, firstSolve: true, rank: null });
    return;
  }
  say('Served! Saving your bowl…');
  try {
    const r = await call<SubmitResponse>('/api/submit', { graph: board.graph(), path });
    me = r.me;
    stats = r.stats;
    top = r.top;
    rank = r.rank;
    renderHeader();
    say(r.improved ? 'Bowl saved.' : `Served again. Your best is still $${r.me.today?.cost ?? used}.`);
    openResult(r.me.today ?? r.result, { improved: r.improved, firstSolve: r.firstSolve, rank: r.rank });
  } catch (e) {
    say(e instanceof Error ? e.message : 'Could not save your bowl.');
    openResult({ cost: used, steps, stars: stars(used, p.par), hinted: !!hint, path, ms: sinceStart() }, { improved: true, firstSolve: true, rank: null });
  }
}

hintBtn.addEventListener('click', () => {
  if (mode !== 'daily' || !init) return;
  if (hint) {
    say('Par recipe uses: ' + hint.map((t) => blockDef(t).label).join('  ') + '. Order and wiring are up to you.');
    return;
  }
  showDialog('ok', 'PEEK AT A HINT?', '', [
    { label: 'Not yet', cls: 'paper', run: hideDialog },
    {
      label: 'Show me',
      cls: 'butter',
      run: async () => {
        hideDialog();
        if (!me?.username) {
          showLoginPrompt();
          return;
        }
        try {
          const r = await call<HintResponse>('/api/hint', {});
          hint = r.recipe;
          say('Par recipe uses: ' + hint.map((t) => blockDef(t).label).join('  ') + '. Order and wiring are up to you.');
        } catch (e) {
          say(e instanceof Error ? e.message : 'No hint right now.');
        }
      },
    },
  ]);
});

trashBtn.addEventListener('click', () => {
  if (cooking) return;
  board.clear();
  say(goal(mode === 'daily' && init ? init.puzzle : current()));
  sfx('trash');
});

/* ---------- sheets ---------- */
function openSheet(html: string, cls = '') {
  sheet.innerHTML = `<div class="card ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  sheet.hidden = false;
  board.setLocked(true);
  sheet.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
}
function closeSheet() {
  sheet.hidden = true;
  sheet.innerHTML = '';
  board.setLocked(cooking);
}
sheet.addEventListener('click', (e) => {
  if (e.target === sheet) closeSheet();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!sheet.hidden) closeSheet();
    else hideDialog();
  }
});

const BOWL = icon('bowl');

function countdown() {
  const ms = Math.max(0, nextAt - Date.now());
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
setInterval(() => {
  const el = sheet.querySelector('[data-countdown]');
  if (el) el.textContent = countdown();
}, 1000);

function histHTML(p: PublicPuzzle, s: Stats, mine: number | null) {
  const max = Math.max(1, ...s.hist);
  let h = '';
  for (let c = 1; c < s.hist.length; c++) {
    const n = s.hist[c] ?? 0;
    const w = Math.max(6, Math.round((n / max) * 100));
    const cls = c === mine ? ' mine' : c <= p.par ? ' par' : '';
    h += `<div class="hrow"><span>$${c}</span><div class="hbar${cls}" style="width:${w}%">${n}</div></div>`;
  }
  return `<div class="hist" aria-label="How many chefs served it at each cost">${h}</div>`;
}
function chefsHTML(list: Chef[]) {
  if (!list.length) return '<p class="subline">No chefs yet. Yours could be the first bowl.</p>';
  return (
    '<ol class="chefs">' +
    list
      .map(
        (c, i) =>
          `<li class="${c.name === me?.username ? 'me' : ''}"><span class="pos">${i + 1}</span><span>u/${esc(c.name)}${c.hinted ? icon('bulb') : ''}</span><span class="sc">$${c.cost} · ${clock(c.ms)}</span></li>`
      )
      .join('') +
    '</ol>'
  );
}

function openResult(r: MyDay, info: { improved: boolean; firstSolve: boolean; rank: number | null }) {
  if (!init) return;
  const p = init.puzzle;
  const s = stats;
  const custom = p.day >= CUSTOM_BASE;
  const isToday = custom || p.day === init.todayDay;
  const bowls = [0, 1, 2].map((i) => `<span class="${i < r.stars ? 'got' : 'empty'}">${BOWL}</span>`).join('');
  const head = r.stars === 3 ? (r.hinted ? 'Par, with a peek' : 'Chef’s kiss. Par!') : r.stars === 2 ? 'Tasty! One coin over par' : 'Served!';
  const logged = !!me?.username;
  const streakTxt = me && me.streak > 0 ? `${me.streak}` : '–';
  const time = r.ms === undefined ? '–' : clock(r.ms);
  let h =
    `<header class="tbar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${custom ? 'LEVEL CLEARED' : `ORDER UP · #${p.day}`}</span>` +
    `<button class="ibtn" type="button" data-close style="margin-left:auto" aria-label="Close">${icon('close')}</button></header><div class="cbody">` +
    `<div class="bowls" role="img" aria-label="${r.stars} of 3 bowls">${bowls}</div>` +
    `<p class="headline">${head}</p>` +
    `<p class="subline">${p.source} became ${p.target} with <b>${r.cost}</b> block${r.cost === 1 ? '' : 's'} (par ${p.par})${r.hinted ? ' and a hint' : ''}.</p>` +
    `<div class="statrow"><div class="stat"><b>${info.rank ?? rank ?? '–'}</b><span>of ${s?.served ?? 1} chefs</span></div>` +
    `<div class="stat"><b>${time}</b><span>time</span></div>` +
    `<div class="stat"><b>${icon('flame')}${streakTxt}</b><span>streak</span></div></div>`;
  const rv = init.rival;
  if (rv) {
    const beat = r.cost < rv.cost || (r.cost === rv.cost && r.ms !== undefined && r.ms < rv.ms);
    h += `<p class="vs ${beat ? 'won' : 'lost'}">${beat ? `You beat u/${esc(rv.name)}!` : `u/${esc(rv.name)} still leads: $${rv.cost} in ${clock(rv.ms)}`}</p>`;
  }
  if (!isToday) h += `<p class="subline">An old order: no streak today. Today’s is #${init.todayDay}.</p>`;
  h += '<div class="actions">';
  if (logged) {
    h += `<button class="btn mint big" type="button" data-act="challenge" data-focus>Challenge friends</button>`;
    h += '<div class="row">';
    h += `<button class="btn paper" type="button" data-act="share">Comment my bowl</button>`;
    h += `<button class="btn paper" type="button" data-act="sharesheet">Share</button>`;
    h += `<button class="btn butter" type="button" data-act="maker">Make a level</button>`;
    h += '</div>';
    if (r.stars < 3) h += `<div class="row"><button class="btn pink" type="button" data-close>Try for ${p.par} blocks</button></div>`;
  } else {
    h += `<button class="btn mint big" type="button" data-act="login" data-focus>Log in to save your bowl</button>`;
    h += `<div class="row"><button class="btn paper" type="button" data-act="sharesheet">Share</button>`;
    if (r.stars < 3) h += `<button class="btn pink" type="button" data-close>Try for ${p.par} blocks</button>`;
    h += '</div>';
  }
  h += '</div>';
  h += `<p class="sect">LEADERBOARD</p><p class="sub-sect">fewest blocks, then fastest</p>${chefsHTML(top)}`;
  if (s && s.served > 0) h += `<p class="sect">HOW THE CLUB COOKED IT</p>${histHTML(p, s, r.cost)}`;
  if (!custom) h += `<p class="next">Next order in <span data-countdown>${countdown()}</span></p>`;
  h += `<div class="actions"><button class="btn butter big" type="button" data-act="next">Play another level</button></div>`;
  h += '</div>';
  openSheet(h, 'ok');
}

/** Runs a server action that posts as the player. Opens the new post when there is one. */
async function userAction(e: Event, path: string, body: unknown = {}): Promise<boolean> {
  try {
    const ok = await canRunAsUser(e);
    if (!ok) {
      showToast('Allow the app to act for you, then try again.');
      return false;
    }
  } catch {
    // older clients: the server call will say if it is not allowed
  }
  try {
    const r = await call<ActionResponse>(path, body);
    showToast(r.message);
    if (r.ok && r.url) navigateTo(r.url);
    return r.ok;
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'That did not work.');
    return false;
  }
}

/** Sends the player to another post, one they have not played when there is one. */
function playNext() {
  void call<ActionResponse>('/api/next', {})
    .then((r) => {
      showToast(r.message);
      if (r.ok && r.url) navigateTo(r.url);
    })
    .catch(() => showToast('Could not find another level.'));
}

/** The native share sheet: a short brag plus a link to this post. */
function shareResult() {
  if (!init) return;
  const p = init.puzzle;
  const mine = me?.today;
  const text = mine
    ? `I turned ${p.source} into ${p.target} with ${mine.cost} block${mine.cost === 1 ? '' : 's'}${mine.ms !== undefined ? ` in ${clock(mine.ms)}` : ''} in Number Factory. Can you do better?`
    : `Can you turn ${p.source} into ${p.target} in Number Factory?`;
  void showShareSheet({ title: 'Number Factory', text }).catch(() => showToast('Could not open sharing.'));
}

sheet.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  if (t.closest('[data-close]')) return closeSheet();
  const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  if (!act) return;
  if (act === 'share') void userAction(e, '/api/share');
  else if (act === 'challenge') void userAction(e, '/api/challenge');
  else if (act === 'sharesheet') shareResult();
  else if (act === 'maker') openMaker();
  else if (act === 'mk-test') testLevel();
  else if (act === 'mk-pub') void publishLevel(e);
  else if (act === 'mk-add') addBlock(t.closest<HTMLElement>('[data-kind]')?.dataset.kind ?? '');
  else if (act === 'mk-del') editBlock(Number(t.closest<HTMLElement>('[data-ix]')?.dataset.ix), 0);
  else if (act === 'mk-dec') editBlock(Number(t.closest<HTMLElement>('[data-ix]')?.dataset.ix), -1);
  else if (act === 'mk-inc') editBlock(Number(t.closest<HTMLElement>('[data-ix]')?.dataset.ix), 1);
  else if (act === 'mk-step') stepField(t.closest<HTMLElement>('[data-f]')?.dataset.f ?? '', Number(t.closest<HTMLElement>('[data-d]')?.dataset.d));
  else if (act === 'next') playNext();
  else if (act === 'login') showLoginPrompt();
  else if (act === 'practice') loadPractice(practiceDone.findIndex((d) => !d) >= 0 ? practiceDone.findIndex((d) => !d) : 0);
  else if (act === 'help') openHelp();
  else if (act === 'play') closeSheet();
});

function openHelp() {
  const p = current();
  const legend = p.blocks
    .map((t) => {
      const d = blockDef(t);
      return `${blockSwatch(d.label, d.color)}<span>${blockHelp(t)}</span>`;
    })
    .join('');
  openSheet(
    `<header class="tbar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span>HOW TO PLAY</span><button class="ibtn" type="button" data-close style="margin-left:auto" aria-label="Close">${icon('close')}</button></header>` +
      '<div class="cbody help">' +
      '<div class="steps">' +
      `<div class="step">${picDrag()}<p>Drag a block onto the floor. Each one costs a coin.</p></div>` +
      `<div class="step">${picWire()}<p>Drag from a yellow dot to a white dot.</p></div>` +
      `<div class="step">${picCut()}<p>Tap a wire to cut it.</p></div>` +
      `<div class="step">${picCook()}<p>Press COOK. The number rides the wires.</p></div>` +
      `<div class="step">${picCheck()}<p>Checks: <b class="yes">green</b> if true, <b class="no">red</b> if not. Wire red back to loop.</p></div>` +
      '</div>' +
      `<p class="sect">TODAY’S PANTRY</p><div class="legend">${legend}</div>` +
      '<div class="help-actions">' +
      '<button class="btn mint" type="button" data-close data-focus>Let’s cook</button>' +
      (mode === 'daily' ? '<button class="btn paper" type="button" data-act="practice">Practice kitchen</button>' : '') +      '</div></div>',
    'small'
  );
}
helpBtn.addEventListener('click', openHelp);

/* ---------- level maker ---------- */
try {
  const saved: unknown = JSON.parse(store.get('nnc-draft') ?? 'null');
  if (saved && typeof saved === 'object' && 'blocks' in saved && 'source' in saved && 'target' in saved && 'limit' in saved && 'name' in saved) {
    const { name, source, target, limit, blocks } = saved;
    if (typeof name === 'string' && typeof source === 'number' && typeof target === 'number' && typeof limit === 'number' && Array.isArray(blocks))
      draft = { name, source, target, limit, blocks: blocks.filter((b): b is string => typeof b === 'string') };
  }
} catch {
  // a fresh draft is fine
}

function splitType(t: string): { kind: string; n: number | null } {
  const m = /^([a-z]+?)(\d*)$/.exec(t);
  return { kind: m?.[1] ?? t, n: m?.[2] ? Number(m[2]) : null };
}
const parCache = new Map<string, number | null>();
function makerCheck(): { ok: boolean; text: string } {
  const named = draft.name.trim().length >= 2;
  const bad = draftProblem({ ...draft, name: named ? draft.name : 'ok' });
  if (bad) return { ok: false, text: bad };
  const key = `${draft.source}|${draft.target}|${draft.blocks.join(',')}`;
  let par = parCache.get(key);
  if (par === undefined) {
    par = findPar(draft)?.par ?? null;
    parCache.set(key, par);
  }
  if (par === null) return { ok: false, text: `No machine of up to 4 blocks makes ${draft.target}. Try other blocks.` };
  if (par > draft.limit) return { ok: false, text: `Par is ${par}. Give it at least ${par} coins.` };
  if (!named) return { ok: false, text: `Par ${par}. Now give it a name.` };
  return { ok: true, text: `Par ${par}. Ready to cook!` };
}

function makerHTML(): string {
  const st = makerCheck();
  const stepper = (f: 'source' | 'target' | 'limit', label: string, v: number) =>
    `<div class="mk-num" data-f="${f}"><span class="mk-lbl">${label}</span><div class="mk-step">` +
    `<button class="mini" type="button" data-act="mk-step" data-d="-1" aria-label="Less">−</button>` +
    `<input type="number" inputmode="numeric" data-in="${f}" value="${v}" aria-label="${label}">` +
    `<button class="mini" type="button" data-act="mk-step" data-d="1" aria-label="More">+</button></div></div>`;
  const full = draft.blocks.length >= MAX_BLOCKS;
  const kinds = KINDS.map((k) => {
    const t = k.kind + (k.def ?? '');
    const d = blockDef(t);
    return `<button class="mk-kind" type="button" data-act="mk-add" data-kind="${k.kind}"${full ? ' disabled' : ''} title="${esc(blockHelp(t))}" aria-label="Add ${esc(blockHelp(t))}">${blockSwatch(d.label, d.color)}</button>`;
  }).join('');
  const pantry = pantryHTML();
  return (
    `<header class="tbar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span>LEVEL MAKER</span><button class="ibtn" type="button" data-close style="margin-left:auto" aria-label="Close">${icon('close')}</button></header>` +
    '<div class="cbody maker">' +
    `<input class="mk-name" data-in="name" maxlength="40" placeholder="Name your level" value="${esc(draft.name)}" aria-label="Level name">` +
    `<div class="mk-nums">${stepper('source', 'START', draft.source)}${stepper('target', 'GOAL', draft.target)}${stepper('limit', 'COINS', draft.limit)}</div>` +
    `<p class="sect">PANTRY <span class="dim" data-mkcount>${draft.blocks.length}/${MAX_BLOCKS}</span></p><div class="mk-pantry">${pantry}</div>` +
    `<p class="sect">ADD BLOCKS</p><div class="mk-kinds">${kinds}</div>` +
    `<p class="mk-status${st.ok ? ' ok' : ''}" data-mkstatus role="status">${esc(st.text)}</p>` +
    '<div class="help-actions">' +
    `<button class="btn butter" type="button" data-act="mk-test"${st.ok ? '' : ' disabled'}>Try it</button>` +
    `<button class="btn mint" type="button" data-act="mk-pub"${st.ok ? '' : ' disabled'}>Publish</button>` +
    '</div></div>'
  );
}

function openMaker() {
  hideDialog();
  openSheet(makerHTML(), 'small');
}
function pantryHTML(): string {
  return (
    draft.blocks
      .map((t, i) => {
        const d = blockDef(t);
        const num = splitType(t).n !== null;
        return (
          `<div class="mk-item" data-ix="${i}">${blockSwatch(d.label, d.color)}<div class="mk-tools">` +
          (num ? `<button class="mini" type="button" data-act="mk-dec" aria-label="Smaller">−</button><button class="mini" type="button" data-act="mk-inc" aria-label="Bigger">+</button>` : '') +
          `<button class="mini x" type="button" data-act="mk-del" aria-label="Remove">${icon('close')}</button></div></div>`
        );
      })
      .join('') || '<p class="subline">Tap blocks below to stock it.</p>'
  );
}
/** Updates the open maker in place, so nothing flashes or jumps while you edit. */
function refreshMaker() {
  store.set('nnc-draft', JSON.stringify(draft));
  const pantry = sheet.querySelector('.mk-pantry');
  if (!pantry) return;
  pantry.innerHTML = pantryHTML();
  const count = sheet.querySelector('[data-mkcount]');
  if (count) count.textContent = `${draft.blocks.length}/${MAX_BLOCKS}`;
  const full = draft.blocks.length >= MAX_BLOCKS;
  sheet.querySelectorAll<HTMLButtonElement>('.mk-kind').forEach((b) => (b.disabled = full));
  sheet.querySelectorAll<HTMLInputElement>('.mk-step input').forEach((inp) => {
    const f = inp.dataset.in;
    if ((f === 'source' || f === 'target' || f === 'limit') && document.activeElement !== inp) inp.value = String(draft[f]);
  });
  refreshMakerStatus();
}
let statusTimer: ReturnType<typeof setTimeout> | null = null;
function refreshMakerStatus() {
  store.set('nnc-draft', JSON.stringify(draft));
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    const st = makerCheck();
    const el = sheet.querySelector('[data-mkstatus]');
    if (el) {
      el.textContent = st.text;
      el.classList.toggle('ok', st.ok);
    }
    sheet.querySelectorAll<HTMLButtonElement>('[data-act="mk-test"],[data-act="mk-pub"]').forEach((b) => (b.disabled = !st.ok));
  }, 250);
}

const RANGE: Record<'source' | 'target' | 'limit', [number, number]> = { source: [0, 999], target: [0, 9999], limit: [1, 8] };
function setNum(f: string, v: number) {
  if (f !== 'source' && f !== 'target' && f !== 'limit') return;
  const [lo, hi] = RANGE[f];
  draft[f] = Math.max(lo, Math.min(hi, Math.trunc(v)));
}
function stepField(f: string, d: number) {
  if (f !== 'source' && f !== 'target' && f !== 'limit') return;
  setNum(f, draft[f] + d);
  sfx('pick');
  refreshMaker();
}
/** Adds a kind of block, picking a number not already on the shelf. */
function addBlock(kind: string) {
  const k = KINDS.find((x) => x.kind === kind);
  if (!k || draft.blocks.length >= MAX_BLOCKS) return;
  let t = kind;
  if (k.def !== undefined && k.min !== undefined && k.max !== undefined) {
    let n = k.def;
    while (draft.blocks.includes(kind + n) && n <= k.max) n++;
    if (n > k.max) return showToast('All of those are on the shelf.');
    t = kind + n;
  } else if (draft.blocks.includes(t)) return showToast('Already on the shelf.');
  draft.blocks.push(t);
  sfx('pick');
  refreshMaker();
}
/** Removes a block (d = 0) or nudges its number, skipping numbers already on the shelf. */
function editBlock(i: number, d: number) {
  const t = draft.blocks[i];
  if (t === undefined) return;
  if (d === 0) {
    draft.blocks.splice(i, 1);
    sfx('trash');
    return refreshMaker();
  }
  const { kind, n } = splitType(t);
  const k = KINDS.find((x) => x.kind === kind);
  if (n === null || !k || k.min === undefined || k.max === undefined) return;
  let m = n + d;
  while (m >= k.min && m <= k.max && draft.blocks.includes(kind + m)) m += d;
  if (m < k.min || m > k.max) return;
  draft.blocks[i] = kind + m;
  sfx('pick');
  refreshMaker();
}
sheet.addEventListener('input', (e) => {
  const t = e.target;
  if (!(t instanceof HTMLInputElement) || !t.dataset.in) return;
  if (t.dataset.in === 'name') draft.name = t.value;
  else if (t.value !== '') setNum(t.dataset.in, Number(t.value));
  refreshMakerStatus();
});
sheet.addEventListener('change', (e) => {
  const t = e.target;
  if (!(t instanceof HTMLInputElement)) return;
  const f = t.dataset.in;
  if (f === 'source' || f === 'target' || f === 'limit') {
    t.value = String(draft[f]);
    refreshMaker();
  }
});

function testLevel() {
  const b = buildLevel({ ...draft, name: draft.name.trim() || 'Your level' }, 0);
  if (!b.ok) return showToast(b.reason);
  testPuzzle = b.puzzle;
  mode = 'test';
  closeSheet();
  hideDialog();
  board.load({ ...b.puzzle }, null);
  coachOn = false;
  board.setCoach(null);
  cookBtn.classList.remove('coach');
  failures = 0;
  renderHeader();
  say(`${goal(b.puzzle)} Par is ${b.puzzle.par}.`);
}
function testWin(used: number) {
  const par = testPuzzle?.par ?? used;
  showDialog('ok', 'IT WORKS!', used <= par ? 'Par! Ready to share.' : `Made it with ${used}. Par is ${par}.`, [
    { label: 'Edit', cls: 'paper', run: openMaker },
    { label: 'Publish', cls: 'mint', run: (e) => void publishLevel(e) },
  ]);
  say('Your level works.');
}
async function publishLevel(e: Event) {
  if (init && !me?.username) return showLoginPrompt();
  if (!init) return showToast('Open Number Factory on Reddit to publish.');
  const ok = await userAction(e, '/api/level', { ...draft, name: draft.name.trim() });
  if (ok) {
    draft = { ...draft, name: '' };
    store.set('nnc-draft', JSON.stringify(draft));
  }
}

/* ---------- start ---------- */
document.querySelectorAll<HTMLElement>('[data-ico]').forEach((el) => { el.outerHTML = el.dataset.ico === 'help' ? helpIcon() : icon(el.dataset.ico ?? ''); });

async function start() {
  renderMute();
  say('Warming up the kitchen…');
  try {
    init = await call<InitResponse>('/api/init');
    me = init.me;
    stats = init.stats;
    hint = me.hint;
    nextAt = Date.now() + init.nextIn;
    loadDaily();
    if (me.today) {
      try {
        const b = await call<BoardResponse>('/api/board');
        top = b.top;
        rank = b.rank;
        stats = b.stats;
      } catch {
        // the result card still works without the board
      }
      openResult(me.today, { improved: false, firstSolve: false, rank });
    } else if (me.username) {
      void call<BoardResponse>('/api/board').then((b) => {
        top = b.top;
        stats = b.stats;
        renderHeader();
      });
    }
  } catch {
    // Outside Reddit (or offline) the practice kitchen still works.
    loadPractice(0);
  }
  if (store.get('nnc-open-maker')) {
    try {
      localStorage.removeItem('nnc-open-maker');
    } catch {
      // nothing to clear
    }
    openMaker();
  } else if (store.get('nnc-open-help')) {
    try {
      localStorage.removeItem('nnc-open-help');
    } catch {
      // nothing to clear
    }
    openHelp();
  }
}
void start();

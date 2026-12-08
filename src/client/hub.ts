import './style.css';
import './hub.css';
import { navigateTo, requestExpandedMode, showToast } from '@devvit/web/client';
import type { HubResponse } from '../shared/api';
import { plays, row } from './levelrow';
import { cloud, customerArt, hills, stallArt } from './pixel';

const el = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error('missing #' + id);
  return e;
};

let hub: HubResponse | null = null;

el('hbClouds').innerHTML = cloud(40, 30, 4) + cloud(300, 14, 3) + cloud(400, 70, 3);
el('hbHills').innerHTML = hills(480, 90);
function stage(src: string, target: string) {
  el('hbStage').innerHTML = `<g transform="translate(8 42)">${stallArt(src)}</g><g transform="translate(180 70)">${customerArt(target, 'idle')}</g>`;
}
stage('?', '?');

function render(d: HubResponse) {
  hub = d;
  el('hbDate').textContent = ` · ${d.dateLabel}`;
  const t = d.today;
  if (t) {
    stage(String(t.source), String(t.target));
    el('hbStage').setAttribute('aria-label', `Today’s order: turn ${t.source} into ${t.target}`);
    el('hbName').textContent = `Turn ${t.source} into ${t.target}`;
    el('hbPlays').textContent = `${plays(t.plays)} · par ${t.par}${t.played ? ' · served ✓' : ''}`;
    const b = el('hbLevel');
    b.textContent = t.level;
    b.className = `hb-badge ${t.level}`;
    b.hidden = false;
    el('hbGo').textContent = t.played ? 'SEE RESULTS' : 'LET’S COOK';
  } else {
    el('hbName').textContent = 'Today’s order is on its way';
    el('hbPlays').textContent = 'Play it here meanwhile.';
  }
  if (d.featured.length) el('hbFeat').innerHTML = d.featured.map(row).join('');
}

async function load() {
  try {
    const res = await fetch('/api/hub');
    if (!res.ok) throw new Error(String(res.status));
    render(await res.json());
  } catch {
    el('hbName').textContent = 'Today’s order';
    el('hbPlays').textContent = 'Could not load the list.';
  }
}
void load();

/** Opens the game in this post, with a flag the game reads on load. */
function openGame(e: MouseEvent, flag?: string) {
  if (flag) {
    try {
      localStorage.setItem(flag, '1');
    } catch {
      // without storage the game just opens normally
    }
  }
  requestExpandedMode(e, 'game');
}

el('hbGo').addEventListener('click', (e) => {
  const url = hub?.today?.url;
  if (url) navigateTo(url);
  else openGame(e);
});
el('hbCreate').addEventListener('click', (e) => openGame(e, 'nnc-open-maker'));
el('hbHelp').addEventListener('click', (e) => openGame(e, 'nnc-open-help'));
el('hbRandom').addEventListener('click', () => {
  const all = hub?.levels ?? [];
  const fresh = all.filter((l) => !l.played);
  const from = fresh.length ? fresh : all;
  const pick = from[Math.floor(Math.random() * from.length)];
  if (!pick) return showToast('No levels yet. Make one!');
  navigateTo(pick.url);
});

el('hbBrowse').addEventListener('click', (e) => requestExpandedMode(e, 'browse'));
document.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const url = t.closest<HTMLElement>('.hb-row')?.dataset.url;
  if (url) navigateTo(url);
});

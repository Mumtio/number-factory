import './style.css';
import './hub.css';
import { navigateTo } from '@devvit/web/client';
import type { HubResponse, LevelCard } from '../shared/api';
import { row } from './levelrow';

const list = document.getElementById('bwList');
let levels: LevelCard[] = [];
let filter: 'new' | 'all' = 'new';

function render() {
  if (!list) return;
  const shown = filter === 'new' ? levels.filter((l) => !l.played) : levels;
  list.innerHTML = shown.length
    ? shown.map(row).join('')
    : `<li class="hb-empty">${filter === 'new' ? 'You have played every level. Make a new one!' : 'No levels yet.'}</li>`;
  document.querySelectorAll<HTMLElement>('.hb-tab').forEach((t) => {
    const on = t.dataset.f === filter;
    t.classList.toggle('on', on);
    t.setAttribute('aria-selected', String(on));
  });
}

async function load() {
  try {
    const res = await fetch('/api/hub');
    if (!res.ok) throw new Error(String(res.status));
    const d: HubResponse = await res.json();
    levels = d.levels;
    // Nothing new to play: show everything rather than an empty list.
    if (!levels.some((l) => !l.played)) filter = 'all';
    render();
  } catch {
    if (list) list.innerHTML = '<li class="hb-empty">Could not load the levels.</li>';
  }
}
void load();

document.addEventListener('click', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  const tab = t.closest<HTMLElement>('.hb-tab');
  if (tab) {
    filter = tab.dataset.f === 'all' ? 'all' : 'new';
    return render();
  }
  const url = t.closest<HTMLElement>('.hb-row')?.dataset.url;
  if (url) navigateTo(url);
});

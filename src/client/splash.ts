import './style.css';
import './splash.css';
import { requestExpandedMode } from '@devvit/web/client';
import type { InitResponse } from '../shared/api';
import { clock } from '../shared/time';

import { cloud, customerArt, hills, stallArt } from './pixel';

const el = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (!e) throw new Error('missing #' + id);
  return e;
};
const go = el('spGo');
go.addEventListener('click', (e) => requestExpandedMode(e, 'game'));
// The game reads this flag on load and opens the level maker.
el('spMake').addEventListener('click', (e) => {
  try {
    localStorage.setItem('nnc-open-maker', '1');
  } catch {
    // without storage the game just opens normally
  }
  requestExpandedMode(e, 'game');
});

el('spClouds').innerHTML = cloud(40, 30, 4) + cloud(300, 14, 3) + cloud(400, 70, 3);
el('spHills').innerHTML = hills(480, 90);
function stage(src: string, target: string) {
  el('spStage').innerHTML = `<g transform="translate(8 42)">${stallArt(src)}</g><g transform="translate(180 70)">${customerArt(target, 'idle')}</g>`;
}
stage('?', '?');

async function load() {
  try {
    const res = await fetch('/api/init?view=splash');
    if (!res.ok) throw new Error(String(res.status));
    const d: InitResponse = await res.json();
    const p = d.puzzle;
    stage(String(p.source), String(p.target));
    el('spStage').setAttribute('aria-label', `Today’s order: turn ${p.source} into ${p.target}`);
    const mine = d.me.today;
    if (mine) {
      el('spLine').textContent = mine.stars === 3 ? `Served with ${mine.cost} blocks. Perfect!` : `Served with ${mine.cost} blocks. Can you use ${p.par}?`;
      go.textContent = mine.stars === 3 ? 'SEE RESULTS' : 'TRY AGAIN';
    } else if (d.rival) {
      el('spLine').textContent = `u/${d.rival.name} did it with ${d.rival.cost} blocks in ${clock(d.rival.ms)}. Beat that.`;
      go.textContent = 'TAKE THE CHALLENGE';
    } else {
      el('spLine').textContent = `Turn ${p.source} into ${p.target} with ${p.par} blocks.`;
      go.textContent = d.author ? 'PLAY THIS LEVEL' : 'START COOKING';
    }
  } catch {
    // the splash still works with its defaults
  }
}
void load();

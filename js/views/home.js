import { esc } from '../util.js';
import { PLANNED, lessonMeta } from '../data.js';
import { getState, lessonProgress, onProgress } from '../progress.js';
import { stageHtml, mountBoard } from './common.js';

export function render(root) {
  root.innerHTML = stageHtml('<div class="home-side"></div>', { controls: false, moves: false });
  const board = mountBoard(root, { movable: 'none' });
  const side = root.querySelector('.home-side');
  function draw() {
    const st = getState();
    const last = st.meta.last;
    if (last?.fen) board.load([], { startFen: last.fen }); else board.load([]);
    const rows = side => PLANNED.filter(p => p[2] === side).map(([id, name]) => {
      const meta = lessonMeta(id);
      if (!meta) return `<div class="prog-row"><span>${esc(name)} <span class="tag plain">Lesson in progress</span></span><span></span><span></span></div>`;
      const p = lessonProgress(id);
      const total = meta.lines.length;
      const learned = meta.lines.filter(l => p.learned[l.id]).length;
      const viewed = meta.lines.filter(l => p.viewed[l.id]).length;
      const done = viewed === total;
      return `<a class="item" href="#lesson-${esc(id)}"><span>${esc(meta.name)}${done ? ' <span class="check" title="Every line studied">✓</span>' : ''}<span class="sub">${learned} of ${total} lines learned · ${viewed} of ${total} studied</span></span><span class="bar" aria-hidden="true"><i style="width:${Math.round(100 * learned / total)}%"></i></span></a>`;
    }).join('');
    const mistakes = st.mistakes.items.slice(0, 5);
    side.innerHTML = `
      <h1>Your openings</h1>
      ${last ? `<div class="card"><h2 style="margin-top:0">Continue where you left off</h2><p>${esc(last.label)}</p><a class="btn" href="#${esc(last.route)}">Continue</a></div>`
             : `<div class="card"><h2 style="margin-top:0">Start here</h2><p>Begin with the Italian Game, the model lesson for all the others.</p><a class="btn" href="#lesson-italian">Open the Italian lesson</a></div>`}
      <h2>As White</h2><div class="list">${rows('white')}</div>
      <h2>As Black</h2><div class="list">${rows('black')}</div>
      <h2>Games and mistakes</h2>
      <div class="card"><p>${st.games.length} game${st.games.length === 1 ? '' : 's'} played against the engine.</p>
      ${mistakes.length ? '<p class="small muted">Your most frequent opening mistakes:</p><ul class="plans">' + mistakes.map(m => `<li>${esc(m.label)}: you played ${esc(m.played)}, better was ${esc(m.better)}${m.count > 1 ? ` (${m.count} times)` : ''}</li>`).join('') + '</ul>' : '<p class="small muted">Mistakes you make in replays and games will be listed here.</p>'}
      <div class="row"><a class="btn ghost" href="#library">Browse all openings</a><a class="btn ghost" href="#play">Play the engine</a></div></div>`;
  }
  draw();
  const off = onProgress(draw);
  return () => { off(); board.destroy(); };
}

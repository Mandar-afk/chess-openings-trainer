import { esc, numbered } from '../util.js';
import { loadOpenings, openingAt, coveredBy, lessonMeta, lessonForFamily, nameForFens } from '../data.js';
import { setLast } from '../progress.js';
import { stageHtml, mountBoard } from './common.js';
import { setPlayPreset } from './play.js';

export async function render(root, idx) {
  await loadOpenings();
  const o = openingAt(idx);
  if (!o) { root.innerHTML = '<div class="card"><h1>Opening not found</h1><a class="btn" href="#library">Back to the library</a></div>'; return; }
  const cov = coveredBy(o.epd);
  const lesson = cov ? lessonMeta(cov) : null;
  const related = !lesson ? lessonForFamily(o.family) : null;
  root.innerHTML = stageHtml(`
    <p><a href="#library">← Library</a></p>
    <h1>${esc(o.name)}</h1>
    <p><span class="tag plain">${esc(o.eco)}</span> ${lesson ? `<a class="tag" href="#lesson-${esc(lesson.id)}">Full lesson: ${esc(lesson.name)}</a>` : '<span class="tag warn">Moves only</span>'}</p>
    ${lesson ? `<p>This position is covered in the <a href="#lesson-${esc(lesson.id)}">${esc(lesson.name)} lesson</a>, with reasons for each move, plans and traps.</p>`
             : `<p class="muted">Moves only: there is no full lesson for this line yet.${related ? ` A related lesson exists: <a href="#lesson-${esc(related.id)}">${esc(related.name)}</a>.` : ''}</p>`}
    <div class="card"><p class="small muted" style="margin-bottom:4px">Moves</p><p>${esc(numbered(o.sans))}</p></div>
    <div class="card"><p class="small muted" style="margin-bottom:4px">Position on the board</p><p id="pname"></p>
    <p class="small muted">Keep playing moves on the board: the name updates by position, so transpositions are recognised.</p></div>
    <div class="row"><button type="button" class="btn" id="playit">Play this line against the engine</button><a class="btn ghost" href="#explore">Free board</a></div>
    <p class="kbd">Keyboard: ← → to step, Home/End, F to flip.</p>`);
  const pname = root.querySelector('#pname');
  const board = mountBoard(root, {
    onChange: b => {
      const n = nameForFens(b.fens.slice(0, b.cursor + 1));
      pname.innerHTML = n ? `<strong>${esc(n.name)}</strong> <span class="eco">${esc(n.eco)}</span>${n.atPly < b.cursor ? ` <span class="small muted">(last named position, ${b.cursor - n.atPly} move${b.cursor - n.atPly > 1 ? 's' : ''} later)</span>` : ''}` : '<span class="muted">Starting position</span>';
    },
  });
  board.load(o.sans, { cursor: 'end' });
  root.querySelector('#playit').addEventListener('click', () => { setPlayPreset({ kind: 'library', index: o.i }); location.hash = 'play'; });
  setLast('opening-' + o.i, `${o.name} (moves)`, board.fen);
  return () => board.destroy();
}

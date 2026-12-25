import { esc } from '../util.js';
import { nameForFens, coveredBy, lessonMeta } from '../data.js';
import { stageHtml, mountBoard } from './common.js';
import { epdOfFen } from '../util.js';

export function render(root) {
  root.innerHTML = stageHtml(`
    <h1>Free board</h1>
    <p class="muted">Play moves for both sides. The opening is named by position, so different move orders that reach the same position get the same name.</p>
    <div class="card"><p class="small muted" style="margin-bottom:4px">Opening</p><p id="pname"></p><p id="plesson"></p></div>
    <div class="row"><button type="button" class="btn ghost" id="undo">Take back</button><button type="button" class="btn ghost" id="reset">Reset</button></div>
    <p class="kbd">Tap a piece then a square, or drag. Keyboard: ← → to step, F to flip.</p>`);
  const pname = root.querySelector('#pname'), pl = root.querySelector('#plesson');
  const board = mountBoard(root, {
    onChange: b => {
      const n = nameForFens(b.fens.slice(0, b.cursor + 1));
      pname.innerHTML = n ? `<strong>${esc(n.name)}</strong> <span class="eco">${esc(n.eco)}</span>` : '<span class="muted">No named opening yet</span>';
      const cov = coveredBy(epdOfFen(b.fen));
      const m = cov && lessonMeta(cov);
      pl.innerHTML = m ? `This exact position is in the <a href="#lesson-${esc(m.id)}">${esc(m.name)} lesson</a>.` : '';
    },
  });
  root.querySelector('#undo').addEventListener('click', () => { if (board.length) { board.positions.pop(); board.cursor = Math.min(board.cursor, board.length); board.sync(); } });
  root.querySelector('#reset').addEventListener('click', () => board.load([]));
  return () => board.destroy();
}

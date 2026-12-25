import { Board, controlsHtml, bindControls } from '../board.js';

export function stageHtml(side, { controls = true, moves = true, extraControls = '', under = '' } = {}) {
  return `<div class="stage">
    <section class="board-col">
      <div class="board-wrap"><div class="board"></div></div>
      ${controls ? controlsHtml(extraControls) : ''}
      ${moves ? '<div class="moves" aria-label="Move list"></div>' : ''}
      ${under ? `<div class="under">${under}</div>` : ''}
    </section>
    <section class="side-col">${side}</section>
  </div>`;
}

export function mountBoard(root, opts = {}) {
  const board = new Board(root.querySelector('.board'), { moveList: root.querySelector('.moves'), ...opts });
  const ctl = root.querySelector('.controls');
  if (ctl) bindControls(ctl, () => board);
  return board;
}

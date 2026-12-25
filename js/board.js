// Board component: chessground for display and input, chess.js for rules.
import { Chessground } from 'chessground';
import { Chess } from 'chess.js';
import { esc } from './util.js';

let active = null;
export const activeBoard = () => active;

const BRUSH = { g: 'green', r: 'red', b: 'blue', y: 'yellow' };
export function toShapes(arrows = [], highlights = []) {
  const out = [];
  for (const a of arrows) { const [b, s] = a.includes(':') ? a.split(':') : ['g', a]; out.push({ orig: s.slice(0, 2), dest: s.slice(2, 4), brush: BRUSH[b] || 'green' }); }
  for (const x of highlights) { const [b, s] = x.includes(':') ? x.split(':') : ['g', x]; out.push({ orig: s, brush: BRUSH[b] || 'green' }); }
  return out;
}

export class Board {
  constructor(host, opts = {}) {
    this.host = host;
    this.opts = opts;
    this.orientation = opts.orientation || 'white';
    this.movable = opts.movable ?? 'both'; // 'both' | 'white' | 'black' | 'none'
    this.onUserMove = opts.onUserMove || (mv => { this.push(mv); return true; });
    this.onChange = opts.onChange || (() => {});
    this.moveListEl = opts.moveList || null;
    this.startFen = new Chess().fen();
    this.positions = [{ fen: this.startFen }];
    this.cursor = 0;
    this.shapes = [];
    host.classList.add('cg-host');
    this.cg = Chessground(host, {
      fen: this.startFen,
      orientation: this.orientation,
      coordinates: true,
      animation: { enabled: true, duration: 180 },
      highlight: { lastMove: true, check: true },
      movable: { free: false, showDests: true, events: { after: (o, d) => this._afterUser(o, d) } },
      premovable: { enabled: false },
      draggable: { enabled: true, showGhost: true },
      selectable: { enabled: true },
      drawable: { enabled: true, visible: true },
    });
    active = this;
    host.addEventListener('pointerdown', () => { active = this; }, { passive: true });
    if (this.moveListEl) this.moveListEl.addEventListener('click', e => { const p = e.target.closest('[data-ply]'); if (p) this.goto(+p.dataset.ply); });
    this.sync();
  }
  destroy() { this.cg.destroy(); if (active === this) active = null; }
  get length() { return this.positions.length - 1; }
  get fen() { return this.positions[this.cursor].fen; }
  get sans() { return this.positions.slice(1).map(p => p.san); }
  get sansToCursor() { return this.positions.slice(1, this.cursor + 1).map(p => p.san); }
  get fens() { return this.positions.map(p => p.fen); }
  get atEnd() { return this.cursor === this.length; }
  // A chess.js game replayed up to the cursor (keeps history for repetition rules).
  chessAt(i = this.cursor) { const c = new Chess(this.startFen); for (let k = 1; k <= i; k++) c.move(this.positions[k].san); return c; }
  turnAt(i = this.cursor) { return this.positions[i].fen.split(' ')[1] === 'w' ? 'white' : 'black'; }

  load(sans = [], { startFen = null, cursor = 0 } = {}) {
    this.startFen = startFen || new Chess().fen();
    const c = new Chess(this.startFen);
    this.positions = [{ fen: c.fen() }];
    for (const s of sans) { const m = c.move(s); this.positions.push({ fen: c.fen(), san: m.san, from: m.from, to: m.to }); }
    this.cursor = cursor === 'end' ? this.length : Math.min(cursor, this.length);
    this.sync();
  }
  // Adds a move after the cursor (anything after the cursor is dropped). Returns the move or null.
  push(input) {
    const c = this.chessAt();
    let m;
    try { m = c.move(input); } catch { this.sync(); return null; }
    this.positions = this.positions.slice(0, this.cursor + 1);
    this.positions.push({ fen: c.fen(), san: m.san, from: m.from, to: m.to });
    this.cursor = this.length;
    this.sync();
    return m;
  }
  goto(i, force = false) { if (this.lockNav && !force) return; this.cursor = Math.max(0, Math.min(this.length, i)); this.sync(); }
  step(d) { this.goto(this.cursor + d); }
  first() { this.goto(0); }
  last() { this.goto(this.length); }
  flip() { this.orientation = this.orientation === 'white' ? 'black' : 'white'; this.cg.set({ orientation: this.orientation }); this.onChange(this, 'flip'); }
  setOrientation(o) { this.orientation = o; this.cg.set({ orientation: o }); }
  setMovable(m) { this.movable = m; this.sync(); }
  setShapes(shapes) { this.shapes = shapes || []; this.cg.setAutoShapes(this.shapes); }

  sync() {
    const p = this.positions[this.cursor];
    const c = new Chess(p.fen);
    const turn = c.turn() === 'w' ? 'white' : 'black';
    const can = this.movable === 'both' || this.movable === turn;
    const dests = new Map();
    if (can && !c.isGameOver()) for (const m of c.moves({ verbose: true })) { if (!dests.has(m.from)) dests.set(m.from, []); dests.get(m.from).push(m.to); }
    this.cg.set({
      fen: p.fen, turnColor: turn, check: c.inCheck() ? turn : false,
      lastMove: p.from ? [p.from, p.to] : undefined,
      movable: { color: can ? turn : undefined, dests },
    });
    this.cg.setAutoShapes(this.shapes);
    this.renderMoveList();
    this.onChange(this, 'move');
  }
  renderMoveList() {
    const el = this.moveListEl; if (!el) return;
    const startPly = (this.startFen.split(' ')[1] === 'b' ? 1 : 0) + 2 * (+this.startFen.split(' ')[5] - 1);
    let html = '';
    this.positions.slice(1).forEach((p, i) => {
      const ply = startPly + i;
      if (ply % 2 === 0) html += `<span class="mn">${ply / 2 + 1}.</span>`;
      else if (i === 0) html += `<span class="mn">${Math.floor(ply / 2) + 1}...</span>`;
      html += `<button type="button" class="mv${i + 1 === this.cursor ? ' cur' : ''}" data-ply="${i + 1}">${esc(p.san)}</button>`;
    });
    el.innerHTML = html || '<span class="muted">No moves yet</span>';
    el.querySelector('.cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  async _afterUser(orig, dest) {
    const c = new Chess(this.fen);
    const piece = c.get(orig);
    let promotion;
    if (piece?.type === 'p' && (dest[1] === '8' || dest[1] === '1')) {
      promotion = await this._pickPromotion(piece.color);
      if (!promotion) { this.sync(); return; }
    }
    const ok = await this.onUserMove({ from: orig, to: dest, promotion }, this);
    if (ok === false) this.sync();
  }
  _pickPromotion(color) {
    return new Promise(resolve => {
      const box = document.createElement('div');
      box.className = 'promo';
      const names = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
      box.innerHTML = '<div class="promo-card"><p>Promote to</p>' + Object.keys(names).map(k => `<button type="button" data-p="${k}" class="promo-btn"><piece class="${color === 'w' ? 'white' : 'black'} ${{ q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[k]}"></piece><span>${names[k]}</span></button>`).join('') + '<button type="button" class="btn ghost" data-p="">Cancel</button></div>';
      box.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; box.remove(); resolve(b.dataset.p || null); });
      this.host.parentElement.appendChild(box);
      box.querySelector('button').focus();
    });
  }
}

// Standard controls under a board.
export function controlsHtml(extra = '') {
  return `<div class="controls" role="toolbar" aria-label="Board controls">
    <button type="button" class="icon" data-act="first" title="Start (Home)" aria-label="Go to start">⏮</button>
    <button type="button" class="icon" data-act="prev" title="Back (Left arrow)" aria-label="Back one move">◀</button>
    <button type="button" class="icon" data-act="next" title="Forward (Right arrow)" aria-label="Forward one move">▶</button>
    <button type="button" class="icon" data-act="last" title="End (End)" aria-label="Go to end">⏭</button>
    <button type="button" class="icon" data-act="flip" title="Flip board (F)" aria-label="Flip board">⇅</button>
    ${extra}
  </div>`;
}
export function bindControls(root, getBoard) {
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const bd = getBoard(); if (!bd) return;
    const a = b.dataset.act;
    if (a === 'first') bd.first(); else if (a === 'prev') bd.step(-1); else if (a === 'next') bd.step(1); else if (a === 'last') bd.last(); else if (a === 'flip') bd.flip();
  });
}

document.addEventListener('keydown', e => {
  if (!active || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  if (!active.host.isConnected) return;
  const k = e.key;
  if (k === 'ArrowLeft') { active.step(-1); e.preventDefault(); }
  else if (k === 'ArrowRight') { active.step(1); e.preventDefault(); }
  else if (k === 'Home') { active.first(); e.preventDefault(); }
  else if (k === 'End') { active.last(); e.preventDefault(); }
  else if (k === 'f' || k === 'F') { active.flip(); }
});

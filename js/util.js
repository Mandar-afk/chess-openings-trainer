// Small shared helpers.
import { Chess } from 'chess.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// EPD key: placement, side, castling, en-passant square only when an en-passant capture is legal.
export function epdOf(chess) {
  const f = chess.fen().split(' ');
  let ep = f[3];
  if (ep !== '-' && !chess.moves({ verbose: true }).some(m => m.flags.includes('e'))) ep = '-';
  return [f[0], f[1], f[2], ep].join(' ');
}
export function epdOfFen(fen) { return epdOf(new Chess(fen)); }

// "1. e4 e5 2.Nf3" or "e4 e5 Nf3" -> ["e4","e5","Nf3"]
export function parseMoves(text) {
  return String(text || '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/(\d+)\.(\.\.)?/g, ' ')
    .replace(/[,;]/g, ' ')
    .split(/\s+/)
    .filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*|\.+)$/.test(t));
}

// Plays SANs; returns {chess, fens, moves(verbose)} or throws.
export function playLine(sans, startFen) {
  const c = startFen ? new Chess(startFen) : new Chess();
  const fens = [c.fen()];
  const moves = [];
  for (const s of sans) {
    const m = c.move(s);
    moves.push(m); fens.push(c.fen());
  }
  return { chess: c, fens, moves };
}

export function uciToMove(uci) { return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }; }

export function pvToSan(fen, pv, max = 8) {
  const c = new Chess(fen); const out = [];
  for (const u of (pv || []).slice(0, max)) {
    try { out.push(c.move(uciToMove(u)).san); } catch { break; }
  }
  return out;
}

// Formats a SAN list with move numbers, starting at a given ply (0 = White's first move).
export function numbered(sans, startPly = 0) {
  let out = '';
  sans.forEach((s, i) => {
    const ply = startPly + i;
    if (ply % 2 === 0) out += `${ply / 2 + 1}.${s} `;
    else out += (i === 0 ? `${Math.floor(ply / 2) + 1}...` : '') + s + ' ';
  });
  return out.trim();
}
export function moveLabel(ply, san) {
  return ply % 2 === 0 ? `${ply / 2 + 1}.${san}` : `${Math.floor(ply / 2) + 1}...${san}`;
}

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export function material(chess, color) {
  let s = 0;
  for (const row of chess.board()) for (const sq of row) if (sq && sq.color === color) s += VAL[sq.type];
  return s;
}
const NAMES = { 1: 'a pawn', 2: 'two pawns', 3: 'a minor piece (or three pawns)', 5: 'a rook (or equivalent)', 9: 'a queen (or equivalent)' };
export function materialWords(n) {
  if (n <= 0) return '';
  if (NAMES[n]) return NAMES[n];
  return `${n} points of material`;
}

// Score from the side-to-move's view -> text from a given colour's view.
export function scoreText(cp) {
  if (cp == null) return '?';
  if (cp > 50000) return 'mate for you';
  if (cp < -50000) return 'mate against you';
  const p = cp / 100;
  return (p > 0 ? '+' : '') + p.toFixed(1);
}

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// Turns engine data about a wrong move into a plain review.
import { Chess } from 'chess.js';
import { esc, pvToSan, numbered, material, materialWords, moveLabel, uciToMove } from './util.js';

export function cpUser(cp) { // cp already from the user's view
  if (cp > 50000) return 'a forced mate for you';
  if (cp < -50000) return 'a forced mate against you';
  const p = cp / 100; return (p >= 0 ? '+' : '') + p.toFixed(1);
}

// Material swing for `color` along a PV from `fen`.
export function materialSwing(fen, pv, color, plies = 8) {
  const c = new Chess(fen);
  const opp = color === 'w' ? 'b' : 'w';
  const before = material(c, color) - material(c, opp);
  for (const u of (pv || []).slice(0, plies)) { try { c.move(uciToMove(u)); } catch { break; } }
  const after = material(c, color) - material(c, opp);
  return before - after; // > 0 means color loses material
}

// m: { ply, played, fenBefore, fenAfter, userColor, evalBest, evalPlayed (user view cp), pvAfter (uci from fenAfter), better: {san, why}, punished: [san...] , tactic }
export function reviewHtml(m) {
  const refut = pvToSan(m.fenAfter, m.pvAfter, 8);
  const lost = materialSwing(m.fenAfter, m.pvAfter, m.userColor);
  const parts = [];
  parts.push(`<h3>Where it went wrong</h3><p>Move <strong>${esc(moveLabel(m.ply, m.played))}</strong>.</p>`);
  let why = `<h3>Why it was weak</h3><p>Stockfish's evaluation from your side went from <strong>${esc(cpUser(m.evalBest))}</strong> (with the lesson move) to <strong>${esc(cpUser(m.evalPlayed))}</strong> after your move.</p>`;
  if (refut.length) why += `<p>Stockfish's best reply line: <strong>${esc(numbered(refut, m.ply + 1))}</strong>.</p>`;
  if (lost > 0) why += `<p>Along that line you lose ${esc(materialWords(lost))}.</p>`;
  else if (refut.length) why += `<p>The line wins no material at once; the loss is in position (king safety, piece activity or the centre).</p>`;
  if (m.tactic) why += `<div class="card"><p class="small muted" style="margin-bottom:4px">From the lesson: ${esc(m.tactic.title)}</p><p>${esc(m.tactic.explain)}</p><p>${esc(m.tactic.punish)}</p></div>`;
  parts.push(why);
  if (m.punished?.length) parts.push(`<h3>How it was punished</h3><p>The game went on: <strong>${esc(numbered(m.punished, m.ply + 1))}</strong>.</p>`);
  if (m.better) parts.push(`<h3>What to play instead</h3><p><strong>${esc(moveLabel(m.ply, m.better.san))}</strong>${m.better.why ? ': ' + esc(m.better.why) : ''}</p>`);
  return `<div class="review">${parts.join('')}</div>`;
}

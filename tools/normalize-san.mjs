// Rewrites every SAN in lesson files to chess.js canonical form (e.g. Nge2 -> Ne2 when a knight is pinned).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { Chess } from '../lib/chess.js';
import { parsePgnMoves } from './chessutil.mjs';
const dir = new URL('../data/lessons/', import.meta.url);
const toPgn = sans => sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s).join(' ');
for (const f of readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'index.json')) {
  const L = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); let n = 0;
  for (const l of L.lines) { const c = new Chess(); for (const m of l.moves) { const r = c.move(m.san); if (r.san !== m.san) { n++; m.san = r.san; } } }
  for (const arr of [L.structures, L.traps, L.mistakes]) for (const t of arr) {
    const c = new Chess(); const out = parsePgnMoves(t.moves).map(s => c.move(s).san);
    if (out.join(' ') !== parsePgnMoves(t.moves).join(' ')) { n++; t.moves = toPgn(out); }
  }
  if (n) { writeFileSync(new URL(f, dir), JSON.stringify(L, null, 1) + '\n'); console.log(f, 'fixed', n); }
}

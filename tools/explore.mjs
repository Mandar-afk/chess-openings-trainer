// Helper for lesson authors: shows Stockfish's view of a position reached by PGN moves.
// node tools/explore.mjs "e4 e5 Nf3 Nc6 Bc4" [--all] [--depth 16]
//   default: top 5 moves with eval and principal variation (SAN)
//   --all:   every legal move with how much it loses vs the best move (finds mistakes/traps)
import { Chess } from '../lib/chess.js';
import { parsePgnMoves } from './chessutil.mjs';
import { Pool } from './engine.mjs';
const args = process.argv.slice(2);
const all = args.includes('--all');
const di = args.indexOf('--depth'); const depth = di >= 0 ? +args[di + 1] : 16;
const pgn = args.filter((a, i) => !a.startsWith('--') && (di < 0 || i !== di + 1))[0] || '';
const c = new Chess(); for (const s of parsePgnMoves(pgn)) c.move(s);
const pool = new Pool(+(process.env.SF_PROCS || 2));
const san = (fen, pv, n = 10) => { const x = new Chess(fen); const o = []; for (const u of pv.slice(0, n)) { try { o.push(x.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } } return o.join(' '); };
const f = v => Math.abs(v) > 50000 ? (v > 0 ? '#' : '-#') + (100000 - Math.abs(v)) : (v / 100).toFixed(2);
const fen = c.fen();
console.log('FEN', fen, '| to move:', c.turn() === 'w' ? 'White' : 'Black');
if (!all) {
  const r = await pool.eval(fen, depth, 5);
  for (const l of r) console.log(f(l.cp).padStart(7), ' ', san(fen, l.pv));
} else {
  const best = (await pool.eval(fen, depth))[0];
  const rows = await Promise.all(c.moves().map(async m => {
    const x = new Chess(fen); x.move(m);
    if (x.isCheckmate()) return { m, loss: best.cp - 100000, after: 100000, pv: '' };
    const e = (await pool.eval(x.fen(), depth))[0];
    return { m, loss: best.cp + e.cp, after: -e.cp, pv: san(x.fen(), e.pv, 8) };
  }));
  rows.sort((a, b) => a.loss - b.loss);
  for (const r of rows) console.log(r.m.padEnd(7), 'eval', f(r.after).padStart(7), ' loss', f(r.loss).padStart(7), '  refutation:', r.pv);
}
pool.close();

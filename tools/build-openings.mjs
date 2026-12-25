// Builds data/openings.json from the lichess-org/chess-openings TSV files (CC0).
// Every line is replayed with chess.js; illegal lines are reported and skipped.
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from '../lib/chess.js';
import { epdOf, parsePgnMoves } from './chessutil.mjs';

const dir = new URL('./openings-src/', import.meta.url);
const out = [];
let bad = 0;
for (const f of ['a', 'b', 'c', 'd', 'e']) {
  const rows = readFileSync(new URL(f + '.tsv', dir), 'utf8').trim().split('\n').slice(1);
  for (const r of rows) {
    const [eco, name, pgn] = r.split('\t');
    const sans = parsePgnMoves(pgn);
    const c = new Chess();
    try { for (const s of sans) c.move(s); }
    catch (e) { bad++; console.error('ILLEGAL', eco, name, pgn); continue; }
    out.push({ e: eco, n: name, s: c.history().join(' '), k: epdOf(c) });
  }
}
writeFileSync(new URL('../data/openings.json', import.meta.url), '[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n]\n');
console.log('entries', out.length, 'illegal', bad);

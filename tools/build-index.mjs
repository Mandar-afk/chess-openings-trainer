// Builds data/lessons/index.json and data/lesson-coverage.json from the lesson files.
// Run after adding or changing a lesson: node tools/build-index.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { Chess } from '../lib/chess.js';
import { epdOf } from './chessutil.mjs';

const ORDER = ['italian', 'ruy-lopez', 'scotch', 'vienna', 'queens-gambit', 'london', 'catalan', 'english', 'sicilian', 'french', 'caro-kann', 'scandinavian', 'pirc-modern', 'petrov', 'qgd', 'qga', 'slav', 'semi-slav', 'nimzo-indian', 'kings-indian', 'grunfeld', 'dutch'];
const dir = new URL('../data/lessons/', import.meta.url);
const index = [], coverage = {};
let report = {};
try { report = JSON.parse(readFileSync(new URL('./verify-report.json', import.meta.url), 'utf8')); } catch {}
const onlyPassing = process.argv.includes('--only-passing');
for (const id of ORDER) {
  const f = new URL(id + '.json', dir);
  if (!existsSync(f)) continue;
  let L;
  try { L = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { console.error('skip', id, e.message); continue; }
  if (onlyPassing && !report[id]?.pass) { console.error('skip (not passing verify)', id); continue; }
  index.push({ id, name: L.name, side: L.side, eco: L.eco, families: L.families, start: L.start,
    lines: L.lines.map(l => ({ id: l.id, title: l.title, name: l.name })),
    counts: { lines: L.lines.length, structures: (L.structures || []).length, traps: (L.traps || []).length, mistakes: (L.mistakes || []).length },
    verified: !!report[id]?.pass });
  // Positions from the end of the lesson's defining moves onwards (at least 3 plies in), so
  // generic early positions such as 1.e4 are not claimed by one lesson.
  const startLen = Math.max(3, (L.start || '').replace(/\d+\./g, ' ').trim().split(/\s+/).filter(Boolean).length);
  for (const line of L.lines) {
    const c = new Chess();
    line.moves.forEach((m, i) => { c.move(m.san); if (i + 1 < startLen) return; const k = epdOf(c); if (!(k in coverage)) coverage[k] = id; });
  }
}
writeFileSync(new URL('index.json', dir), JSON.stringify(index, null, 1));
writeFileSync(new URL('../data/lesson-coverage.json', import.meta.url), JSON.stringify(coverage));
console.log('lessons', index.map(l => l.id).join(', '), '| covered positions', Object.keys(coverage).length);

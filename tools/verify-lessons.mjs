// Checks lesson files: schema, depth, move legality (chess.js), names against the
// lichess dataset, and every line / trap / mistake against Stockfish.
// Usage: node tools/verify-lessons.mjs [lessonId ...]   (no ids = all lessons)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { Chess } from '../lib/chess.js';
import { epdOf, parsePgnMoves } from './chessutil.mjs';
import { Pool } from './engine.mjs';

const LDIR = new URL('../data/lessons/', import.meta.url);
const openings = JSON.parse(readFileSync(new URL('../data/openings.json', import.meta.url), 'utf8'));
const byEpd = new Map(openings.map(o => [o.k, o]));
const names = new Set(openings.map(o => o.n));
const SQ = /^[a-h][1-8]$/;
const BRUSH = { g: 1, r: 1, b: 1, y: 1 };
const LINE_ERR = +(process.env.LINE_ERR || 90);    // cp loss that fails a lesson move
const LINE_WARN = +(process.env.LINE_WARN || 55);
const TRAP_MIN = 150, MISTAKE_MIN = 70, PUNISH_TOL = 45, TRAP_FINAL = 150, MISTAKE_FINAL = 70;

const pool = new Pool();
const ids = process.argv.slice(2).length ? process.argv.slice(2) :
  readdirSync(LDIR).filter(f => f.endsWith('.json') && f !== 'index.json').map(f => f.replace('.json', ''));

const fmt = cp => Math.abs(cp) > 50000 ? (cp > 0 ? 'mate' : '-mate') : (cp / 100).toFixed(2);
function checkShapes(errs, where, o) {
  for (const a of o.arrows || []) { const [b, s] = a.includes(':') ? a.split(':') : ['g', a]; if (!BRUSH[b] || !SQ.test(s.slice(0, 2)) || !SQ.test(s.slice(2, 4)) || s.length !== 4) errs.push(`${where}: bad arrow ${a}`); }
  for (const h of o.highlights || []) { const [b, s] = h.includes(':') ? h.split(':') : ['g', h]; if (!BRUSH[b] || !SQ.test(s)) errs.push(`${where}: bad highlight ${h}`); }
}
function text(errs, where, v, min = 20) { if (typeof v !== 'string' || v.trim().length < min) errs.push(`${where}: missing or too short text`); }
function startsWith(sans, start) { return start.every((s, i) => sans[i] === s); }

// Play a SAN list from the start; returns {fens, epds, sans} or throws with the failing move.
function replay(sans, where, errs) {
  const c = new Chess(); const fens = [c.fen()]; const epds = [epdOf(c)];
  for (let i = 0; i < sans.length; i++) {
    let m; try { m = c.move(sans[i]); } catch { errs.push(`${where}: illegal move ${i + 1}. ${sans[i]} (ply ${i})`); return null; }
    if (m.san !== sans[i]) errs.push(`${where}: write ply ${i} as ${m.san}, not ${sans[i]}`);
    fens.push(c.fen()); epds.push(epdOf(c));
  }
  return { fens, epds, end: c };
}
async function evals(fens) { return Promise.all(fens.map(async f => { const c = new Chess(f); if (c.isCheckmate()) return { cp: -100000, pv: [] }; if (c.isDraw() || c.isStalemate()) return { cp: 0, pv: [] }; return (await pool.eval(f))[0]; })); }
const uciToSan = (fen, pv, n = 6) => { const c = new Chess(fen); const out = []; for (const u of pv.slice(0, n)) { try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } } return out.join(' '); };

async function verify(id) {
  const errs = [], warns = [];
  let L;
  try { L = JSON.parse(readFileSync(new URL(id + '.json', LDIR), 'utf8')); } catch (e) { return { id, errs: ['cannot parse: ' + e.message], warns }; }
  if (L.id !== id) errs.push('id must match file name');
  if (!['white', 'black'].includes(L.side)) errs.push('side must be white|black');
  text(errs, 'name', L.name, 3);
  if (!Array.isArray(L.families) || !L.families.length) errs.push('families[] required');
  for (const f of L.families || []) if (!openings.some(o => o.n === f || o.n.startsWith(f + ':'))) errs.push(`family "${f}" not in dataset`);
  if (!Array.isArray(L.idea) || L.idea.length < 2) errs.push('idea needs >= 2 paragraphs'); else L.idea.forEach((p, i) => text(errs, 'idea ' + i, p, 60));
  const start = parsePgnMoves(L.start || '');
  if (!start.length) errs.push('start (PGN of the defining moves) required');
  const sideColor = L.side === 'white' ? 'w' : 'b';
  const whyMap = new Map();
  const lineKeys = [];

  // ---- lines
  if (!Array.isArray(L.lines) || L.lines.length < 5) errs.push('need >= 5 lines (main line + >= 4 variations)');
  const lineIds = new Set();
  for (const [li, line] of (L.lines || []).entries()) {
    const where = `line ${line.id || li}`;
    if (!line.id || lineIds.has(line.id)) errs.push(`${where}: unique id required`); lineIds.add(line.id);
    text(errs, where + ' title', line.title, 3); text(errs, where + ' summary', line.summary, 40);
    if (!names.has(line.name)) errs.push(`${where}: name "${line.name}" is not a dataset opening name`);
    const sans = (line.moves || []).map(m => m.san);
    if (sans.length < 12) errs.push(`${where}: too short (${sans.length} plies, need >= 12)`);
    if (!startsWith(sans, start)) errs.push(`${where}: must begin with the lesson start moves`);
    const r = replay(sans, where, errs); if (!r) continue;
    if (!r.epds.some(k => byEpd.get(k)?.n === line.name)) errs.push(`${where}: never reaches a position named "${line.name}" in the dataset`);
    line.moves.forEach((m, i) => {
      checkShapes(errs, `${where} ply ${i}`, m);
      const key = r.epds[i] + '|' + m.san;
      if (m.why) { text(errs, `${where} ply ${i} (${m.san}) why`, m.why, 15); if (!whyMap.has(key)) whyMap.set(key, m.why); }
      else if (!whyMap.has(key)) errs.push(`${where} ply ${i} (${m.san}): no "why" and no earlier line explains this move`);
    });
    lineKeys.push({ where, line, r });
  }
  // engine pass over lines
  for (const { where, line, r } of lineKeys) {
    const ev = await evals(r.fens);
    line.moves.forEach((m, i) => {
      const loss = ev[i].cp + ev[i + 1].cp; // mover's best minus mover's result
      const best = uciToSan(r.fens[i], ev[i].pv, 1);
      if (best === m.san) return;
      if (loss > LINE_ERR && !m.mistake) errs.push(`${where} ply ${i} ${m.san}: Stockfish says it loses ${fmt(loss)} (best ${best}). Fix, or mark "mistake": true and explain`);
      else if (loss > LINE_WARN && !m.mistake) warns.push(`${where} ply ${i} ${m.san}: loses ${fmt(loss)} vs ${best}`);
      if (m.mistake && loss < MISTAKE_MIN) warns.push(`${where} ply ${i} ${m.san}: marked mistake but only loses ${fmt(loss)}`);
    });
    const endEval = ev[ev.length - 1].cp * (r.end.turn() === 'w' ? 1 : -1);
    line.endEval = endEval; // white POV, reported only
  }

  // ---- structures
  if (!Array.isArray(L.structures) || L.structures.length < 2) errs.push('need >= 2 structures');
  for (const [i, s] of (L.structures || []).entries()) {
    const where = `structure ${i}`;
    text(errs, where + ' title', s.title, 3); text(errs, where + ' text', s.text, 60);
    for (const side of ['white', 'black']) if (!Array.isArray(s[side]) || s[side].length < 2) errs.push(`${where}: needs >= 2 ${side} plans`); else s[side].forEach((p, j) => text(errs, `${where} ${side} plan ${j}`, p, 20));
    checkShapes(errs, where, s);
    const sans = parsePgnMoves(s.moves || '');
    if (!startsWith(sans, start)) errs.push(`${where}: moves must begin with the lesson start moves`);
    replay(sans, where, errs);
  }

  // ---- traps and mistakes
  async function tactic(t, where, minLoss, victimColor, finalMin) {
    text(errs, where + ' title', t.title, 3); text(errs, where + ' explain', t.explain, 60); text(errs, where + ' punish', t.punish, 40);
    checkShapes(errs, where, t);
    const sans = parsePgnMoves(t.moves || '');
    if (!startsWith(sans, start)) errs.push(`${where}: moves must begin with the lesson start moves`);
    const r = replay(sans, where, errs); if (!r) return;
    const mp = t.mistakePly;
    if (!(Number.isInteger(mp) && mp >= start.length - 1 && mp < sans.length - 1)) { errs.push(`${where}: mistakePly must index the bad move and be followed by the punishment`); return; }
    const moverColor = mp % 2 === 0 ? 'w' : 'b';
    if (victimColor && moverColor !== victimColor) errs.push(`${where}: the mistake at ply ${mp} (${sans[mp]}) is played by the wrong side for this section`);
    const ev = await evals(r.fens);
    const loss = ev[mp].cp + ev[mp + 1].cp;
    const best = uciToSan(r.fens[mp], ev[mp].pv, 1);
    if (!(loss >= minLoss)) errs.push(`${where}: ${sans[mp]} only loses ${fmt(loss)} by Stockfish (need >= ${fmt(minLoss)}); best was ${best}`);
    for (let i = mp + 1; i < sans.length; i++) {
      if ((i % 2 === 0 ? 'w' : 'b') === moverColor) continue; // victim's later moves are free
      const l = ev[i].cp + ev[i + 1].cp; const b = uciToSan(r.fens[i], ev[i].pv, 1);
      const after = -ev[i + 1].cp;
      if (b !== sans[i] && l > PUNISH_TOL && after < 400) errs.push(`${where}: punishing move ${sans[i]} (ply ${i}) is not best (loses ${fmt(l)}, best ${b})`);
    }
    const n = sans.length; const last = ev[n].cp * ((n % 2 === 0 ? 'w' : 'b') === moverColor ? -1 : 1);
    if (!(last >= finalMin)) errs.push(`${where}: final position is only ${fmt(last)} for the punishing side (need >= ${fmt(finalMin)})`);
    t._check = { loss, best, final: last };
  }
  const traps = L.traps || [];
  if (traps.length < 3) errs.push('need >= 3 traps');
  if (!traps.some(t => t.kind === 'set')) errs.push('need a trap to set (kind "set")');
  if (!traps.some(t => t.kind === 'avoid')) errs.push('need a trap to avoid (kind "avoid")');
  const opp = sideColor === 'w' ? 'b' : 'w';
  for (const [i, t] of traps.entries()) {
    if (!['set', 'avoid'].includes(t.kind)) errs.push(`trap ${i}: kind must be set|avoid`);
    await tactic(t, `trap ${i} (${t.title})`, TRAP_MIN, t.kind === 'set' ? opp : sideColor, TRAP_FINAL);
  }
  const mist = L.mistakes || [];
  if (mist.length < 3) errs.push('need >= 3 opponent mistakes');
  for (const [i, t] of mist.entries()) await tactic(t, `mistake ${i} (${t.title})`, MISTAKE_MIN, opp, MISTAKE_FINAL);

  return { id, errs, warns, L };
}

const results = [];
for (const id of ids) {
  const res = await verify(id);
  results.push(res);
  console.log(`\n=== ${id}: ${res.errs.length ? 'FAIL' : 'PASS'} (${res.errs.length} errors, ${res.warns.length} warnings)`);
  for (const e of res.errs) console.log('  ERROR ' + e);
  for (const w of res.warns) console.log('  warn  ' + w);
  if (res.L) for (const l of res.L.lines || []) if (l.endEval !== undefined) console.log(`  line ${l.id}: ends ${fmt(l.endEval)} (White's view)`);
}
// keep a machine-readable report
let report = {}; try { report = JSON.parse(readFileSync(new URL('./verify-report.json', import.meta.url), 'utf8')); } catch {}
for (const r of results) report[r.id] = { pass: !r.errs.length, errors: r.errs.length, warnings: r.warns.length, at: new Date().toISOString() };
writeFileSync(new URL('./verify-report.json', import.meta.url), JSON.stringify(report, null, 1));
pool.close();
process.exit(results.some(r => r.errs.length) ? 1 : 0);

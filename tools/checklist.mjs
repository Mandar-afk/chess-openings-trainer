// Writes CHECKLIST.md: the 22 lessons with their verification status and section counts.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const ORDER = [['italian', 'Italian Game'], ['ruy-lopez', 'Ruy Lopez'], ['scotch', 'Scotch Game'], ['vienna', 'Vienna Game'], ['queens-gambit', "Queen's Gambit"], ['london', 'London System'], ['catalan', 'Catalan'], ['english', 'English Opening'], ['sicilian', 'Sicilian Defence'], ['french', 'French Defence'], ['caro-kann', 'Caro-Kann Defence'], ['scandinavian', 'Scandinavian Defence'], ['pirc-modern', 'Pirc/Modern Defence'], ['petrov', "Petrov's Defence"], ['qgd', "Queen's Gambit Declined"], ['qga', "Queen's Gambit Accepted"], ['slav', 'Slav Defence'], ['semi-slav', 'Semi-Slav Defence'], ['nimzo-indian', 'Nimzo-Indian Defence'], ['kings-indian', "King's Indian Defence"], ['grunfeld', 'Grünfeld Defence'], ['dutch', 'Dutch Defence']];
let report = {}; try { report = JSON.parse(readFileSync(new URL('./verify-report.json', import.meta.url), 'utf8')); } catch {}
const rows = ORDER.map(([id, name]) => {
  const f = new URL(`../data/lessons/${id}.json`, import.meta.url);
  if (!existsSync(f)) return `| [ ] | ${name} | not written | | | | | |`;
  const L = JSON.parse(readFileSync(f, 'utf8'));
  const r = report[id];
  const ok = r?.pass;
  return `| [${ok ? 'x' : ' '}] | ${name} | ${L.side} | ${L.lines.length} | ${L.structures?.length ?? 0} | ${L.traps?.length ?? 0} | ${L.mistakes?.length ?? 0} | ${ok ? 'PASS' : r ? `FAIL (${r.errors} errors)` : 'not checked'}${r ? ' ' + r.at.slice(0, 16).replace('T', ' ') + ' UTC' : ''} |`;
});
const done = ORDER.filter(([id]) => report[id]?.pass && existsSync(new URL(`../data/lessons/${id}.json`, import.meta.url))).length;
writeFileSync(new URL('../CHECKLIST.md', import.meta.url), `# Lesson checklist (${done} of 22 complete)\n\nA lesson is complete only when every part is written (idea, main line and variations with a reason for every move, structures with plans for both sides, traps to set and avoid, common opponent mistakes) and \`node tools/verify-lessons.mjs <id>\` passes: every move legal (chess.js), every line name in the dataset, every line move within 0.90 pawns of Stockfish's best unless marked as a mistake, and every trap and mistake confirmed by Stockfish.\n\n| Done | Opening | Side | Lines | Structures | Traps | Mistakes | Verification |\n|---|---|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
console.log('CHECKLIST.md:', done, 'of 22 complete');

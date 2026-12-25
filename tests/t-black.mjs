import { launch, newPage, move, text } from './lib.mjs';
import { Chess } from '/home/user/cot/lib/chess.js';
const id = process.argv[2] || 'pirc-modern';
const b = await launch(); const p = await newPage(b, 390, 844);
await p.goto('http://localhost:8123/#lesson-' + id); await p.waitForSelector('.pane');
await p.click('[data-tab=lines]'); await p.click('#replay');
const L = await (await fetch(`http://localhost:8123/data/lessons/${id}.json`)).json();
const line = L.lines[0]; const c = new Chess(); const me = L.side === 'white' ? 0 : 1;
for (let i = 0; i < line.moves.length; i++) {
  const san = line.moves[i].san;
  if (i % 2 === me) { await p.waitForTimeout(200); const m = new Chess(c.fen()).move(san); await move(p, m.from, m.to); if (m.promotion) await p.click('.promo [data-p=' + m.promotion + ']'); await p.waitForTimeout(150); }
  else await p.waitForTimeout(900);
  c.move(san);
}
await p.waitForTimeout(800);
console.log(id, 'orientation', await p.evaluate(() => document.querySelector('.cg-wrap').className), '|', (await text(p, '.status')).slice(0, 80));
console.log('LOGS', p.logs); await b.close();

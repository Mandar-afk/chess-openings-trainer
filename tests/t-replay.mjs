import { launch, newPage, move, drag, text } from './lib.mjs';
import { Chess } from '/home/user/cot/lib/chess.js';
const b = await launch();
const W = +process.argv[2] || 1366, H = +process.argv[3] || 900, tag = W < 600 ? 'phone' : 'laptop';
const p = await newPage(b, W, H);
await p.goto('http://localhost:8123/#lesson-italian');
await p.waitForSelector('.pane');
await p.click('[data-tab=lines]');
const L = JSON.parse(await (await fetch('http://localhost:8123/data/lessons/italian.json')).text());
const line = L.lines[0];
async function playSan(fen, san, useDrag) { const c = new Chess(fen); const m = c.move(san); useDrag ? await drag(p, m.from, m.to) : await move(p, m.from, m.to); }
async function boardFen() { return p.evaluate(() => window.__board?.fen); }
// 1) full correct replay
await p.click('#replay');
const c = new Chess();
for (let i = 0; i < line.moves.length; i++) {
  const san = line.moves[i].san;
  if (i % 2 === 0) { await playSan(c.fen(), san, i % 4 === 0); await p.waitForTimeout(150); }
  else await p.waitForTimeout(900);
  c.move(san);
}
await p.waitForTimeout(800);
console.log('FULL:', (await text(p, '.status')).slice(0, 120));
await p.screenshot({ path: `/home/user/cot/test-results/replay-done-${tag}.png` });
// 2) sound move: 3.Bb5 instead of Bc4
await p.click('button:has-text("Redo")');
await move(p, "e2", "e4"); await p.waitForTimeout(1000);
await move(p, "g1", "f3"); await p.waitForTimeout(1000);
await move(p, 'f1', 'b5');
await p.waitForFunction(() => !document.querySelector('.status').innerText.includes('Checking'), null, { timeout: 60000 });
console.log('SOUND:', (await text(p, '.status')).slice(0, 200));
await p.screenshot({ path: `/home/user/cot/test-results/replay-sound-${tag}.png` });
await p.click('button:has-text("Continue with the lesson move")');
await p.waitForTimeout(900);
console.log('AFTER CONTINUE:', (await text(p, '.status')).slice(0, 100), '| moves:', (await text(p, '.moves')).replace(/\n/g, ' '));
// 3) mistake: 4.c3 -> instead 4.Ng5? no: play 4.Bxf7+?? (loses bishop)
await move(p, 'c4', 'f7');
await p.waitForFunction(() => !document.querySelector('.status').innerText.includes('Checking'), null, { timeout: 60000 });
console.log('MISTAKE:', (await text(p, '.status')).slice(0, 200));
await p.waitForTimeout(2500); // engine replies
console.log('moves after engine:', (await text(p, '.moves')).replace(/\n/g, ' '));
// play one more random legal move as white then stop
await p.click('button:has-text("Stop and review")');
await p.waitForTimeout(300);
console.log('REVIEW:', (await text(p, '#rreview')).replace(/\n+/g, ' | ').slice(0, 900));
await p.screenshot({ path: `/home/user/cot/test-results/replay-review-${tag}.png`, fullPage: true });
await p.click('button:has-text("Restart from this position")');
await p.waitForTimeout(500);
console.log('RESTART:', (await text(p, '.status')), '| moves:', (await text(p, '.moves')).replace(/\n/g, ' '));
await p.goto('http://localhost:8123/#home'); await p.waitForTimeout(800);
console.log('HOME:', (await text(p, '.home-side')).replace(/\n+/g, ' | ').slice(0, 600));
console.log('LOGS', p.logs);
await b.close();

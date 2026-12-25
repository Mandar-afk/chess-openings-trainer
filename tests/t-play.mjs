import { launch, newPage, move, text } from './lib.mjs';
import { Chess } from '/home/user/cot/lib/chess.js';
const b = await launch();
const W = +process.argv[2] || 1366, H = +process.argv[3] || 900, tag = W < 600 ? 'phone' : 'laptop';
const mode = process.argv[4] || 'normal';
const p = await newPage(b, W, H);
await p.goto('http://localhost:8123/#play');
await p.waitForSelector('#start');
await p.evaluate(() => { const e = document.querySelector('#elo'); e.value = 1350; e.dispatchEvent(new Event('input')); });
if (mode === 'mistake') await p.selectOption('#mode', 'mistake');
await p.waitForTimeout(500);
await p.screenshot({ path: `/home/user/cot/test-results/play-setup-${tag}.png` });
await p.click('#start');
const t0 = Date.now();
let n = 0;
while (Date.now() - t0 < 240000) {
  await p.waitForTimeout(300);
  const st = await text(p, '.status');
  if (/Analysing|won|checkmated|Draw|resigned/.test(st) && !/Your move/.test(st)) break;
  if (/^Your move/.test(st)) {
    // pick a move: the book move if offered, else a random legal move
    const fen = await p.evaluate(() => document.querySelector('.moves') && window.__dbgFen?.());
    const sans = (await text(p, '.moves')).split(/\s+/).filter(x => x && !/^\d+\.+$/.test(x) && x !== 'No' && x !== 'moves' && x !== 'yet');
    const c = new Chess(); for (const s of sans) c.move(s);
    const bookM = st.match(/continues with \d+\.+(\S+)\./);
    let mv;
    if (bookM && n < 40 && Math.random() < 0.9) mv = c.move(bookM[1]);
    else { const ms = c.moves({ verbose: true }); const caps = ms.filter(m => m.captured); const pick = (caps.length && Math.random() < 0.6 ? caps : ms); mv = pick[Math.floor(Math.random() * pick.length)]; }
    if (mv.promotion) { /* rare: let picker handle */ }
    await move(p, mv.from, mv.to);
    if (mv.promotion) { await p.waitForTimeout(200); await p.click('.promo [data-p=q]').catch(() => {}); }
    n++;
    await p.waitForTimeout(200);
  }
}
console.log('user moves', n, 'status', await text(p, '.status'));
await p.waitForFunction(() => document.querySelector('#gres')?.innerText.length > 10, null, { timeout: 300000 });
console.log('RESULT:', (await text(p, '#gres')).replace(/\n+/g, ' | ').slice(0, 1200));
await p.screenshot({ path: `/home/user/cot/test-results/play-result-${tag}.png`, fullPage: true });
console.log('LOGS', p.logs);
await b.close();

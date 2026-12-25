import { launch, newPage, move, drag, text } from './lib.mjs';
const b = await launch();
const W = +process.argv[2] || 1366, H = +process.argv[3] || 900, tag = W < 600 ? 'phone' : 'laptop';
const p = await newPage(b, W, H);
await p.goto('http://localhost:8123/#lesson-italian');
await p.waitForSelector('.pane');
await p.screenshot({ path: `/home/user/cot/test-results/lesson-idea-${tag}.png`, fullPage: true });
await p.click('[data-tab=lines]');
for (let i = 0; i < 9; i++) await p.click('#next');
console.log('WHY:', (await text(p, '.why')).replace(/\n/g, ' | '));
await p.screenshot({ path: `/home/user/cot/test-results/lesson-line-${tag}.png`, fullPage: true });
await p.keyboard.press('End');
console.log('END:', (await text(p, '.why')).slice(0, 200).replace(/\n/g, ' | '));
// structures, traps, mistakes
for (const t of ['structures', 'traps', 'mistakes']) { await p.click(`[data-tab=${t}]`); await p.waitForTimeout(200); await p.screenshot({ path: `/home/user/cot/test-results/lesson-${t}-${tag}.png`, fullPage: true }); }
await p.click('[data-tab=traps]'); await p.click('#tnext'); console.log('TRAP:', (await text(p, '.tstat')));
console.log('LOGS', p.logs);
await b.close();

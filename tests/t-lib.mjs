import { launch, newPage, move, text } from './lib.mjs';
const b = await launch();
const W = +process.argv[2] || 1366, H = +process.argv[3] || 900, tag = W < 600 ? 'phone' : 'laptop';
const p = await newPage(b, W, H);
await p.goto('http://localhost:8123/#library'); await p.waitForSelector('#q');
for (const q of ['najdorf', 'C50', '1.e4 e5 2.Nf3 Nc6 3.Bc4', 'e4 c6 d4 d5', 'grunfeld']) {
  await p.fill('#q', q); await p.waitForTimeout(400);
  const t = await text(p, '#res'); console.log(`SEARCH "${q}":`, t.split('\n').slice(0, 4).join(' | '));
}
await p.fill('#q', ''); await p.waitForTimeout(300);
await p.click('details.fam:has-text("Italian Game") summary'); await p.waitForTimeout(300);
await p.screenshot({ path: `/home/user/cot/test-results/library-${tag}.png` });
await p.check('#flt'); await p.waitForTimeout(300); console.log('FILTER families:', (await text(p, '#res')).split('\n').slice(0, 6).join(' | '));
// opening page for the Italian main line and a moves-only line
await p.uncheck('#flt');
await p.fill('#q', 'Giuoco Pianissimo, Main Line'); await p.waitForTimeout(300);
await p.click('#res a.item'); await p.waitForTimeout(500);
console.log('OPENING PAGE:', (await text(p, '.side-col')).replace(/\n+/g, ' | ').slice(0, 400));
await p.screenshot({ path: `/home/user/cot/test-results/opening-covered-${tag}.png` });
await p.goto('http://localhost:8123/#library'); await p.fill('#q', 'Amar Opening: Paris Gambit'); await p.waitForTimeout(300);
await p.click('#res a.item'); await p.waitForTimeout(500);
console.log('MOVES ONLY:', (await text(p, '.side-col')).replace(/\n+/g, ' | ').slice(0, 300));
// transposition on the free board: 1.Nf3 d5 2.d4
await p.goto('http://localhost:8123/#explore'); await p.waitForSelector('#pname');
await move(p, 'g1', 'f3'); await move(p, 'd7', 'd5'); await move(p, 'd2', 'd4');
console.log('EXPLORE Nf3 d5 d4:', await text(p, '#pname'));
await p.goto('http://localhost:8123/#explore'); await p.waitForSelector('#pname');
await move(p, 'd2', 'd4'); await move(p, 'd7', 'd5'); await move(p, 'g1', 'f3');
console.log('EXPLORE d4 d5 Nf3:', await text(p, '#pname'));
// Italian via two knights move order
await p.goto('http://localhost:8123/#explore'); await p.waitForSelector('#pname');
for (const [a, c] of [['e2','e4'],['e7','e5'],['g1','f3'],['b8','c6'],['f1','c4'],['g8','f6'],['d2','d3'],['f8','c5'],['c2','c3']]) await move(p, a, c);
console.log('EXPLORE Two Knights -> :', await text(p, '#pname'), '|', await text(p, '#plesson'));
await p.screenshot({ path: `/home/user/cot/test-results/explore-${tag}.png` });
// dark mode + persistence
await p.selectOption('#theme', 'dark'); await p.goto('http://localhost:8123/#lesson-italian'); await p.waitForTimeout(600);
await p.reload(); await p.waitForTimeout(800);
console.log('THEME after reload:', await p.evaluate(() => document.documentElement.dataset.theme), '| storage keys:', await p.evaluate(() => Object.keys(localStorage)));
await p.screenshot({ path: `/home/user/cot/test-results/lesson-dark-${tag}.png` });
console.log('LOGS', p.logs);
await b.close();

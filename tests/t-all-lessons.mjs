// Opens every lesson in the index, every line to its end, every structure, trap and mistake.
import { launch, newPage, text } from './lib.mjs';
const b = await launch();
const W = +process.argv[2] || 1366, H = +process.argv[3] || 900;
const p = await newPage(b, W, H);
const index = await (await fetch('http://localhost:8123/data/lessons/index.json')).json();
const problems = [];
for (const l of index) {
  await p.goto('http://localhost:8123/#home'); await p.waitForTimeout(150);
  await p.goto('http://localhost:8123/#lesson-' + l.id); await p.waitForSelector('.tabs');
  const idea = await text(p, '.pane'); if (idea.length < 200) problems.push(l.id + ': idea too short');
  await p.click('[data-tab=lines]');
  for (let i = 0; i < l.lines.length; i++) {
    await p.click(`[data-line="${i}"]`);
    const n = await p.evaluate(() => window.__nmoves ?? null);
    // step through every move and check each has text
    for (let k = 0; k < 80; k++) {
      const w = await text(p, '.why');
      if (/End of the line/.test(w)) break;
      if (k > 0 && !/^Move \d+ of \d+\n/.test(w)) { problems.push(`${l.id} line ${i} step ${k}: ${w.slice(0, 60)}`); break; }
      if (k > 0 && w.split('\n').filter(Boolean)[1]?.split(' ').length < 3) problems.push(`${l.id} line ${i} step ${k}: empty why`);
      await p.keyboard.press('ArrowRight');
    }
  }
  for (const t of ['structures', 'traps', 'mistakes']) {
    await p.click(`[data-tab=${t}]`);
    const cnt = await p.evaluate(sel => document.querySelectorAll(sel).length, t === 'structures' ? '[data-s]' : '[data-t]');
    for (let i = 0; i < cnt; i++) { await p.click(`${t === 'structures' ? '[data-s' : '[data-t'}="${i}"]`); await p.keyboard.press('End'); const c = await text(p, '.pane .card'); if (c.length < 100) problems.push(`${l.id} ${t} ${i} short`); }
  }
  console.log(l.id, 'checked', l.counts);
}
console.log('PROBLEMS', problems.length, problems.slice(0, 30));
console.log('LOGS', p.logs);
await b.close();

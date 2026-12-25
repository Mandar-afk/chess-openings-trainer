import { launch, newPage } from './lib.mjs';
const b = await launch(); const p = await newPage(b, 360, 800);
for (const r of ['#home','#lesson-italian','#library','#play','#explore','#opening-100']) {
await p.goto('http://localhost:8123/'+r); await p.waitForTimeout(700);
console.log(r, await p.evaluate(() => { const out=[]; for (const e of document.querySelectorAll('body *')) { const rc=e.getBoundingClientRect(); if (rc.right > innerWidth+1 && rc.width>0) out.push(e.tagName+'.'+e.className+' '+Math.round(rc.right)); } return document.documentElement.scrollWidth+' '+out.slice(0,6).join(', '); }));
}
await b.close();

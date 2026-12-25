import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
export async function launch() {
  const exe = await chromium.executablePath();
  return pw.launch({ executablePath: exe, args: chromium.args, headless: true });
}
export async function newPage(browser, w, h, ctx) {
  const context = ctx || await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 600 });
  const page = await context.newPage();
  page.logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') page.logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => page.logs.push('PAGEERROR: ' + e.message));
  return page;
}
export async function sq(page, s) {
  const box = await page.locator('.board-wrap cg-board').first().boundingBox();
  const orient = await page.evaluate(() => document.querySelector('.cg-wrap').classList.contains('orientation-black') ? 'black' : 'white');
  let f = s.charCodeAt(0) - 97, r = +s[1] - 1;
  if (orient === 'black') { f = 7 - f; r = 7 - r; }
  const size = box.width / 8;
  return { x: box.x + size * (f + 0.5), y: box.y + size * (7 - r + 0.5) };
}
export async function move(page, from, to) {
  const a = await sq(page, from), b = await sq(page, to);
  await page.mouse.click(a.x, a.y); await page.waitForTimeout(80);
  await page.mouse.click(b.x, b.y); await page.waitForTimeout(150);
}
export async function drag(page, from, to) {
  const a = await sq(page, from), b = await sq(page, to);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x+b.x)/2, (a.y+b.y)/2, { steps: 5 }); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(150);
}
export const text = (page, sel) => page.evaluate(s => document.querySelector(s)?.innerText || '', sel);

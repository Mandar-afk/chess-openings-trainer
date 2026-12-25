import { launch, newPage, text } from './lib.mjs';
const b = await launch();
for (const [w,h] of [[390,844],[1366,900]]) {
const p = await newPage(b, w, h);
const errs=[]; p.on('pageerror', e=>errs.push(String(e))); p.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await p.goto('http://localhost:8123/#home'); await p.waitForTimeout(1500);
console.log(w, 'badge:', await text(p,'#sync'), '| button:', await text(p,'#account'));
await p.click('#account'); await p.waitForTimeout(300);
await p.screenshot({ path: `/home/user/cot/test-results/signin-${w}.png` });
await p.fill('#signin-email', 'not-an-email'); 
await p.click('#signin-close');
// callback hash handling
await p.goto('http://localhost:8123/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'); await p.waitForTimeout(1500);
console.log('after bad link:', (await text(p,'#signin-msg')), '| view:', (await text(p,'main')).slice(0,60).replace(/\n/g,' '));
console.log('ERRS', errs);
}
await b.close();

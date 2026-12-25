import { launch, newPage, text } from './lib.mjs';
const b = await launch(); const p = await newPage(b, 390, 844);
await p.goto('http://localhost:8123/?x=1#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'); await p.waitForTimeout(2000);
console.log('after bad link:', await text(p,'#signin-msg'), '| hash now:', await p.evaluate(()=>location.hash));
await p.screenshot({ path: '/home/user/cot/test-results/signin-error.png' });
await b.close();

// Two devices share progress through a fake Supabase that keeps rows per user and enforces user_id.
import { launch, newPage, text } from './lib.mjs';
const b = await launch();
const rows = new Map(); // key: uid|key -> data
async function device(w, h, uid) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.exposeFunction('__rows', (u) => [...rows.entries()].filter(([k]) => k.startsWith(u + '|')).map(([k, v]) => ({ key: k.slice(u.length + 1), data: v })));
  await ctx.exposeFunction('__upsert', (u, r) => { if (r.user_id !== u) return 'rls'; rows.set(u + '|' + r.key, r.data); return null; });
  await ctx.route('**/lib/supabase.js', route => route.fulfill({ contentType: 'text/javascript', body: `
    window.supabase = { createClient() {
      const uid = ${JSON.stringify(uid)}; const user = { id: uid, email: 'test@example.invalid' };
      return {
        auth: { getSession: async () => ({ data: { session: { user } } }), onAuthStateChange: cb => { setTimeout(() => cb('INITIAL_SESSION', { user }), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signOut: async () => {}, signInWithOtp: async () => ({}) },
        from() {
          const f = { like: null, notLike: null };
          const q = {
            select() { return q; }, eq() { return q; },
            like(c, p) { f.like = p.replace('%', ''); return q; },
            not(c, op, p) { f.notLike = p.replace('%', ''); return q; },
            then(res, rej) { return window.__rows(uid).then(rs => ({ data: rs.filter(r => (f.like == null || r.key.startsWith(f.like)) && (f.notLike == null || !r.key.startsWith(f.notLike))), error: null })).then(res, rej); },
            async upsert(r) { const e = await window.__upsert(uid, r); return { error: e ? { message: e } : null }; },
          };
          return q;
        } };
    } };` }));
  return newPage(b, w, h, ctx);
}
const A = await device(1366, 900, 'u1');
await A.goto('http://localhost:8123/#lesson-italian'); await A.waitForSelector('.pane');
await A.click('[data-tab=lines]'); await A.keyboard.press('End'); await A.waitForTimeout(300);
await A.click('[data-line="2"]'); await A.keyboard.press('End');
await A.waitForTimeout(2500);
console.log('A badge:', await text(A, '#sync'), '| button:', await text(A, '#account'));
console.log('rows:', [...rows.keys()]);
const B = await device(390, 844, 'u1');
await B.goto('http://localhost:8123/#home'); await B.waitForTimeout(2500);
console.log('B badge:', await text(B, '#sync'));
console.log('B home:', (await text(B, '.home-side')).split('\n').filter(l => /Italian Game.*studied|Continue where/.test(l) || /studied/.test(l)).slice(0, 2).join(' | '));
await B.evaluate(async () => { const m = await import('/js/progress.js'); m.markLearned('italian', 'qe7'); });
await B.waitForTimeout(2500);
await A.goto('http://localhost:8123/#home'); await A.reload(); await A.waitForTimeout(2500);
console.log('A after B learned:', (await text(A, '.home-side')).split('\n').filter(l => /learned/.test(l)).slice(0, 1).join(' | '));
const C = await device(390, 844, 'u2');
await C.goto('http://localhost:8123/#home'); await C.waitForTimeout(2500);
console.log('Other user C sees:', (await text(C, '.home-side')).split('\n').filter(l => /learned/.test(l)).slice(0, 1).join(' | '));
console.log('LOGS', A.logs, B.logs, C.logs);
await b.close();

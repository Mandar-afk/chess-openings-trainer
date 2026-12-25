// Router and app shell.
import { loadOpenings, loadLessonIndex } from './data.js';
import { initProgress, onProgress, getSyncStatus, getState, setTheme, accountEmail } from './progress.js';
import { sendLink, signOut, authError, getClient } from './auth.js';
import { engine } from './engine.js';
import * as home from './views/home.js';
import * as library from './views/library.js';
import * as opening from './views/opening.js';
import * as explore from './views/explore.js';
import * as lesson from './views/lesson.js';
import * as play from './views/play.js';

const view = document.getElementById('view');
let cleanup = null;
const hostTheme = document.documentElement.getAttribute('data-theme');

function applyTheme(t) {
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  else if (hostTheme) document.documentElement.setAttribute('data-theme', hostTheme);
  else document.documentElement.removeAttribute('data-theme');
  document.getElementById('theme').value = t || 'auto';
}
document.getElementById('theme').addEventListener('change', e => { setTheme(e.target.value); applyTheme(e.target.value); });

function showSync() {
  const el = document.getElementById('sync');
  const s = getSyncStatus();
  el.textContent = s === 'synced' ? 'Synced to your account' : s === 'connecting' ? 'Connecting…' : s === 'error' ? 'Sync paused, saved on this device' : 'Saved on this device only';
  el.classList.toggle('on', s === 'synced');
  const btn = document.getElementById('account');
  btn.hidden = !getClient();
  btn.textContent = accountEmail ? 'Account' : 'Sign in';
}

// ---------- sign-in dialog ----------
const dlg = document.getElementById('signin');
function openAccount(msg = '') {
  const signed = !!accountEmail;
  document.getElementById('signin-form').hidden = signed;
  document.getElementById('signed-in').hidden = !signed;
  if (signed) document.getElementById('signed-email').textContent = accountEmail;
  document.getElementById('signin-msg').textContent = msg;
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
}
const closeAccount = () => { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); };
document.getElementById('account').addEventListener('click', () => openAccount());
document.getElementById('signin-close').addEventListener('click', closeAccount);
document.getElementById('signed-close').addEventListener('click', closeAccount);
document.getElementById('signout').addEventListener('click', async () => { await signOut().catch(() => {}); closeAccount(); });
document.getElementById('signin-form').addEventListener('submit', async e => {
  e.preventDefault();
  const email = document.getElementById('signin-email').value.trim();
  const msg = document.getElementById('signin-msg'), btn = document.getElementById('signin-send');
  if (!email) return;
  btn.disabled = true; msg.textContent = 'Sending…';
  try { await sendLink(email); msg.textContent = 'Check your email and open the sign-in link on this device. You can close this box.'; }
  catch (err) { msg.textContent = 'Could not send the link: ' + (err?.message || err); }
  finally { btn.disabled = false; }
});

function route() {
  let h = (location.hash || '#home').slice(1);
  if (h.includes('=')) h = 'home'; // sign-in callbacks (#access_token=..., #error=...) land on home
  let mod = home, param = null;
  if (h === 'library') mod = library;
  else if (h === 'explore') mod = explore;
  else if (h === 'play') mod = play;
  else if (h.startsWith('opening-')) { mod = opening; param = +h.slice(8); }
  else if (h.startsWith('lesson-')) { mod = lesson; param = h.slice(7); }
  for (const a of document.querySelectorAll('[data-nav]')) a.classList.toggle('on', a.dataset.nav === (mod === opening ? 'library' : mod === lesson ? 'home' : h.split('-')[0]));
  engine.cancelAll();
  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;
  view.innerHTML = '';
  window.scrollTo(0, 0);
  Promise.resolve(mod.render(view, param)).then(c => { cleanup = c || null; }).catch(e => {
    console.error(e);
    view.innerHTML = '<div class="card"><h1>Something went wrong</h1><p class="muted"></p><a class="btn" href="#home">Back to home</a></div>';
    view.querySelector('.muted').textContent = String(e?.message || e);
  });
}

async function boot() {
  initProgress();
  applyTheme(getState().meta.theme);
  onProgress(() => { showSync(); });
  showSync();
  await Promise.all([loadOpenings(), loadLessonIndex()]);
  window.addEventListener('hashchange', route);
  route();
  if (authError) { openAccount('The sign-in link did not work (' + authError + '). Please request a new one.'); history.replaceState(null, '', location.pathname + location.search + '#home'); }
  engine.start().catch(() => {});
}
boot().catch(e => { view.textContent = 'Could not load the app: ' + (e?.message || e); });

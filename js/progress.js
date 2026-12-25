// Progress: kept in this browser (localStorage) and, when signed in, synced to the
// user's own rows in Supabase (table progress_docs, protected by row-level security).
import { getClient, onAuth, currentUser } from './auth.js';
const KEY = 'cot.v1';
const MAX_MISTAKES = 150, MAX_GAMES = 200;
const now = () => Date.now();

function blank() { return { v: 1, meta: { last: null, theme: 'auto', updatedAt: 0 }, lessons: {}, mistakes: { items: [], updatedAt: 0 }, games: [] }; }

let state = blank();
let listeners = new Set();
let remote = null; // { db, uid }
let remoteReady = false;
let syncStatus = 'local'; // 'local' | 'connecting' | 'synced' | 'error'
const dirty = new Set();

function loadLocal() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1) state = Object.assign(blank(), s); } catch { /* storage unavailable */ }
}
function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ignore */ } }
function emit() { for (const f of listeners) try { f(state); } catch (e) { console.error(e); } }
export const onProgress = f => { listeners.add(f); return () => listeners.delete(f); };
export const getState = () => state;
export const getSyncStatus = () => syncStatus;

function lesson(id) { return state.lessons[id] ||= { viewed: {}, learned: {}, updatedAt: 0 }; }
function touch(docKey) { dirty.add(docKey); saveLocal(); emit(); scheduleRemote(); }

export function setLast(route, label, fen = null, sub = null) { state.meta.last = { route, label, fen, sub, at: now() }; state.meta.updatedAt = now(); touch('meta'); }
export function setTheme(t) { state.meta.theme = t; state.meta.updatedAt = now(); touch('meta'); }
export function markViewed(id, lineId) { const l = lesson(id); if (l.viewed[lineId]) return; l.viewed[lineId] = now(); l.updatedAt = now(); touch('lesson-' + id); }
export function markLearned(id, lineId) { const l = lesson(id); l.learned[lineId] = now(); l.viewed[lineId] ||= now(); l.updatedAt = now(); touch('lesson-' + id); }
export function lessonProgress(id) { return state.lessons[id] || { viewed: {}, learned: {} }; }
export function recordMistake(m) {
  // m: { key, lesson, line, label, played, better, fen }
  const items = state.mistakes.items;
  const ex = items.find(x => x.key === m.key);
  if (ex) { ex.count++; ex.at = now(); } else items.push({ ...m, count: 1, at: now() });
  items.sort((a, b) => b.count - a.count || b.at - a.at);
  state.mistakes.items = items.slice(0, MAX_MISTAKES);
  state.mistakes.updatedAt = now();
  touch('mistakes');
}
export function addGame(g) {
  g.id ||= 'g' + now().toString(36) + Math.random().toString(36).slice(2, 6);
  state.games.unshift(g); state.games = state.games.slice(0, MAX_GAMES);
  saveLocal(); emit();
  if (remoteReady) writeGame(g);
}

// ---------- remote sync ----------
let timer = null;
function scheduleRemote() { if (!remoteReady) return; clearTimeout(timer); timer = setTimeout(flush, 1200); }
async function flush() {
  if (!remoteReady) return;
  const keys = [...dirty]; dirty.clear();
  for (const k of keys) {
    try { await remote.db.doc(`data/users/${remote.uid}/${k}`).set(docFor(k)); }
    catch (e) { console.warn('sync write failed', k, e); dirty.add(k); syncStatus = 'error'; emit(); }
  }
  if (!dirty.size && syncStatus === 'error') { syncStatus = 'synced'; emit(); }
}
function docFor(k) {
  if (k === 'meta') return { ...state.meta };
  if (k === 'mistakes') return { items: state.mistakes.items, updatedAt: state.mistakes.updatedAt };
  if (k.startsWith('lesson-')) return { ...lesson(k.slice(7)) };
  return {};
}
async function writeGame(g) {
  try { await remote.db.doc(`data/users/${remote.uid}/lists/games/${g.id}`).set(g); } catch (e) { console.warn('game sync failed', e); }
}
const snapId = s => s.id ?? s.ref?.id ?? s.data()?._id;

function mergeLesson(a = { viewed: {}, learned: {} }, b = { viewed: {}, learned: {} }) {
  const m = (x = {}, y = {}) => { const o = { ...x }; for (const k in y) o[k] = Math.min(o[k] || Infinity, y[k]); return o; };
  return { viewed: m(a.viewed, b.viewed), learned: m(a.learned, b.learned), updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0) };
}
function mergeMistakes(a, b) {
  const map = new Map();
  for (const x of [...(a.items || []), ...(b.items || [])]) {
    const ex = map.get(x.key);
    if (!ex) map.set(x.key, { ...x }); else { ex.count = Math.max(ex.count, x.count); ex.at = Math.max(ex.at, x.at); }
  }
  return { items: [...map.values()].sort((x, y) => y.count - x.count || y.at - x.at).slice(0, MAX_MISTAKES), updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0) };
}

async function pull() {
  const { db, uid } = remote;
    // First read everything; nothing is written before this answers.
    const snap = await db.collection(`data/users/${uid}`).get();
    if (snap?.metadata?.fromCache) { /* keep going: merge never deletes local data */ }
    const docs = {};
    for (const d of snap.docs || []) { const id = snapId(d); if (id) docs[id] = d.data(); }
    const local = state;
    const merged = blank();
    const rm = docs.meta || {};
    merged.meta = (rm.updatedAt || 0) > (local.meta.updatedAt || 0) ? { ...local.meta, ...rm } : { ...local.meta };
    const ids = new Set([...Object.keys(local.lessons), ...Object.keys(docs).filter(k => k.startsWith('lesson-')).map(k => k.slice(7))]);
    for (const id of ids) merged.lessons[id] = mergeLesson(local.lessons[id], docs['lesson-' + id]);
    merged.mistakes = mergeMistakes(local.mistakes, docs.mistakes || { items: [] });
    try {
      const gs = await db.collection(`data/users/${uid}/lists/games`).get();
      const byId = new Map(local.games.map(g => [g.id, g]));
      for (const d of gs.docs || []) { const g = d.data(); if (g?.id && !byId.has(g.id)) byId.set(g.id, { ...g }); }
      merged.games = [...byId.values()].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, MAX_GAMES);
      for (const g of local.games) if (!(gs.docs || []).some(d => d.data()?.id === g.id)) dirty.add('game:' + g.id);
    } catch { merged.games = local.games; }
    state = merged;
    saveLocal();
    remoteReady = true; syncStatus = 'synced';
    // push anything the remote lacks or has older
    const differs = (k, v) => JSON.stringify(docs[k] ?? null) !== JSON.stringify(v);
    if (differs('meta', docFor('meta'))) dirty.add('meta');
    if (differs('mistakes', docFor('mistakes'))) dirty.add('mistakes');
    for (const id of ids) if (differs('lesson-' + id, docFor('lesson-' + id))) dirty.add('lesson-' + id);
    const gameKeys = [...dirty].filter(k => k.startsWith('game:'));
    for (const k of gameKeys) { dirty.delete(k); const g = state.games.find(x => x.id === k.slice(5)); if (g) writeGame(g); }
    emit();
    flush();
}

// A tiny document store on top of the progress_docs table: one row per (user, key).
function supaStore(client, uid) {
  const parse = path => { const rest = path.split('/').slice(3); return rest[0] === 'lists' && rest[1] === 'games' ? { games: true, id: rest[2] } : { games: false, id: rest[0] }; };
  return {
    collection(path) {
      const { games } = parse(path);
      return { async get() {
        let q = client.from('progress_docs').select('key,data').eq('user_id', uid);
        q = games ? q.like('key', 'game:%') : q.not('key', 'like', 'game:%');
        const { data, error } = await q;
        if (error) throw error;
        return { docs: (data || []).map(r => ({ id: games ? r.key.slice(5) : r.key, data: () => r.data })) };
      } };
    },
    doc(path) {
      const { games, id } = parse(path);
      return { async set(data) {
        const { error } = await client.from('progress_docs').upsert({ user_id: uid, key: games ? 'game:' + id : id, data, updated_at: new Date().toISOString() });
        if (error) throw error;
      } };
    },
  };
}

export let accountEmail = null;
async function connect(user) {
  const client = getClient();
  if (!client || !user) { remote = null; remoteReady = false; accountEmail = null; syncStatus = 'local'; emit(); return; }
  if (remote?.uid === user.id) return;
  accountEmail = user.email || null;
  syncStatus = 'connecting'; emit();
  try {
    remote = { db: supaStore(client, user.id), uid: user.id };
    await pull();
  } catch (e) {
    console.warn('sync unavailable', e);
    remote = null; syncStatus = 'error'; remoteReady = false; emit();
  }
}

let pulling = false;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !remoteReady || pulling) return;
  pulling = true;
  try { await flush(); await pull(); } catch (e) { console.warn('refresh failed', e); } finally { pulling = false; }
});

export function initProgress() {
  loadLocal();
  // The app works from local data at once; sync starts when a signed-in session is found.
  currentUser().then(connect);
  onAuth((event, user) => { if (event === 'SIGNED_OUT') connect(null); else if (user) connect(user); });
}

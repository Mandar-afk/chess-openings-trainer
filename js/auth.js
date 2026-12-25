// Email sign-in (magic link) through Supabase Auth. No passwords are handled by this app.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

let client = null;
export const authError = (() => {
  // A failed or expired sign-in link comes back as #error=...&error_description=...
  const h = location.hash.slice(1);
  if (!h.includes('error_description=')) return null;
  const p = new URLSearchParams(h);
  return p.get('error_description');
})();

export function getClient() {
  if (client) return client;
  const lib = window.supabase;
  if (!lib?.createClient || !SUPABASE_URL || !SUPABASE_KEY) return null;
  client = lib.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
  });
  return client;
}

export async function currentUser() {
  const c = getClient(); if (!c) return null;
  try { const { data } = await c.auth.getSession(); return data?.session?.user || null; } catch { return null; }
}

export async function sendLink(email) {
  const c = getClient(); if (!c) throw new Error('Sign-in is not available.');
  const redirect = location.origin + location.pathname;
  const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
  if (error) throw error;
}

export async function signOut() { const c = getClient(); if (c) await c.auth.signOut(); }

export function onAuth(cb) {
  const c = getClient(); if (!c) return () => {};
  const { data } = c.auth.onAuthStateChange((event, session) => cb(event, session?.user || null));
  return () => data?.subscription?.unsubscribe();
}

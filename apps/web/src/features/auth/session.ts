/// <reference types="vite/client" />
import type { SupabaseClient } from '@supabase/supabase-js';
const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const key = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
export const authConfigured = /^https:\/\/[^\s]+$/.test(url) && key.length > 0 && !key.startsWith('sb_secret_');
let clientPromise: Promise<SupabaseClient> | undefined;
let activeAccount: string | null = null;
function client(): Promise<SupabaseClient> {
  if (!authConfigured) return Promise.reject(new Error('Authentication is not configured'));
  return clientPromise ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } }));
}
export async function signIn(email: string, password: string): Promise<string> {
  const sdk = await client();
  const { data, error } = await sdk.auth.signInWithPassword({ email, password });
  if (error || !data.user || !data.session || data.session.user.id !== data.user.id) throw new Error('Sign-in failed. Check your credentials and connection.');
  activeAccount = data.user.id;
  return activeAccount;
}
export async function signOut(): Promise<void> {
  activeAccount = null;
  const sdk = await client();
  const { error } = await sdk.auth.signOut({ scope: 'local' });
  if (error) throw new Error('Local access ended; provider sign-out could not be confirmed.');
}
/** Boundary for Iheb's foreground worker. Nothing is written to IndexedDB or localStorage. */
export async function getSyncSession(): Promise<{ accountId: string; accessToken: string } | null> {
  const expected = activeAccount;
  if (!expected) return null;
  const { data, error } = await (await client()).auth.getSession();
  const session = data.session;
  if (error || !session || activeAccount !== expected || session.user.id !== expected || !session.expires_at || session.expires_at * 1000 <= Date.now()) return null;
  return { accountId: expected, accessToken: session.access_token };
}

/// <reference types="vite/client" />
import type { SupabaseClient } from '@supabase/supabase-js';
const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const key = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
export const authConfigured = /^https:\/\/[^\s]+$/.test(url) && key.startsWith('sb_publishable_');
const storageKey = 'ocean-pulse.local-profile.v1';
export interface LocalProfile { accountId: string; authenticated: boolean }
function restore(): LocalProfile | null {
  try { const id = sessionStorage.getItem(storageKey); return id && /^[0-9a-f-]{36}$/i.test(id) ? { accountId:id,authenticated:false } : null; } catch { return null; }
}
let profile = restore();
let remember = Boolean(profile);
let activeAccount: string | null = null;
let clientPromise: Promise<SupabaseClient> | undefined;
const listeners = new Set<() => void>();
export const getProfile = () => profile;
export function subscribeToSession(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function publish(next: LocalProfile | null) { profile=next; for (const listener of listeners) listener(); }
function rememberProfile(id: string | null) { try { if (id) sessionStorage.setItem(storageKey,id); else sessionStorage.removeItem(storageKey); } catch { /* storage unavailable */ } }
function client(): Promise<SupabaseClient> {
  if (!authConfigured) return Promise.reject(new Error('Authentication is not configured'));
  return clientPromise ??= import('@supabase/supabase-js').then(({createClient})=>{
    const sdk=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:false}});
    sdk.auth.onAuthStateChange((event,session)=>{
      if (event==='INITIAL_SESSION') return;
      if (event==='SIGNED_OUT') { activeAccount=null; publish(remember && profile ? {...profile,authenticated:false}:null); return; }
      if (activeAccount && session?.user.id===activeAccount) publish({accountId:activeAccount,authenticated:true});
    });
    return sdk;
  });
}
export async function signIn(email:string,password:string,keepLocal=false): Promise<string> {
  const sdk=await client();
  const {data,error}=await sdk.auth.signInWithPassword({email,password});
  if(error || !data.user || !data.session || data.session.user.id!==data.user.id) throw new Error('Sign-in failed.');
  activeAccount=data.user.id; remember=keepLocal; rememberProfile(keepLocal?activeAccount:null);
  publish({accountId:activeAccount,authenticated:true}); return activeAccount;
}
export interface SignUpResult { accountId: string; confirmationRequired: boolean }
export async function signUp(email:string,password:string,keepLocal=false): Promise<SignUpResult> {
  const sdk=await client();
  const {data,error}=await sdk.auth.signUp({email,password});
  if(error) throw new Error(error.message || 'Sign-up failed.');
  if(!data.user) throw new Error('Sign-up failed.');
  // Supabase returns no session when email confirmation is required (the default).
  if(!data.session){ return {accountId:data.user.id,confirmationRequired:true}; }
  activeAccount=data.user.id; remember=keepLocal; rememberProfile(keepLocal?activeAccount:null);
  publish({accountId:activeAccount,authenticated:true});
  return {accountId:activeAccount,confirmationRequired:false};
}
export async function signOut(): Promise<void> {
  activeAccount=null; remember=false; rememberProfile(null); publish(null);
  if(!clientPromise) return;
  const {error}=await (await clientPromise).auth.signOut({scope:'local'});
  if(error) throw new Error('Provider sign-out could not be confirmed.');
}
export async function getSyncSession(): Promise<{accountId:string;accessToken:string}|null> {
  const expected=activeAccount; if(!expected) return null;
  const {data,error}=await (await client()).auth.getSession();
  const session=data.session;
  if(error || !session || activeAccount!==expected || session.user.id!==expected || !session.expires_at || session.expires_at*1000<=Date.now()) return null;
  return {accountId:expected,accessToken:session.access_token};
}

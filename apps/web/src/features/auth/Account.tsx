import { useState, type FormEvent } from 'react';
import { authConfigured, signIn, signOut } from './session';
export default function Account({ account, onAccount, online }: { account: string | null; onAccount: (id: string | null) => void; online: boolean }) {
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || !online) return;
    setBusy(true); setMessage('');
    try { const id = await signIn(email.trim(),password); onAccount(id); setEmail(''); setPassword(''); }
    catch { setMessage('Sign-in failed. Check your account details and connection.'); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true); setMessage(''); onAccount(null);
    try { await signOut(); } catch { setMessage('Local access ended; provider sign-out could not be confirmed.'); } finally { setBusy(false); }
  }
  return <section className="panel account" aria-labelledby="account-title"><h2 id="account-title">Reporter account</h2>
    {account ? <><p>Signed in for this session. Local reports stay isolated to your account.</p><button disabled={busy} className="secondary" onClick={() => void logout()}>Sign out</button></> :
    !authConfigured ? <p className="muted">Account sign-in is not configured. You can explore and compose a report, but cannot queue it yet.</p> :
    <form onSubmit={submit}><div className="field-row"><label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required/></label><label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required/></label><button disabled={busy || !online}>{busy ? 'Signing in…' : 'Sign in'}</button></div><p className="muted">Use a provisioned reporter account. After a page reload, reconnect and sign in again to access local reports.</p></form>}
    <p role="status">{message}</p></section>;
}

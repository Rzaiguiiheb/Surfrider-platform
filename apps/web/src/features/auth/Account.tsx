import { useState, type FormEvent } from 'react';
import { authConfigured, signIn, signOut, signUp, type LocalProfile } from './session';

export default function Account({ profile, online, onBeforeSignOut }: {
  profile: LocalProfile | null;
  online: boolean;
  onBeforeSignOut?: (accountId: string) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [remember, setRemember] = useState(Boolean(profile));

  function changeMode() {
    setCreating(!creating);
    setPassword('');
    setConfirmation('');
    setMessage('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !online) return;
    setMessage('');
    if (creating && password !== confirmation) {
      setMessage('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (creating) {
        const result = await signUp(email.trim(), password);
        setCreating(false);
        setRemember(false);
        if (result === 'confirm-email') {
          setMessage('If a confirmation email arrives, follow the link, then return here to sign in.');
        } else {
          setEmail('');
          setMessage('Your account is ready. You’re signed in.');
        }
      } else {
        await signIn(email.trim(), password, remember);
        setEmail('');
      }
      setPassword('');
      setConfirmation('');
    } catch {
      setMessage(creating
        ? 'Could not create an account. Check your email, password and connection. If you already have an account, sign in instead.'
        : 'Sign-in failed. Check your credentials and connection.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setMessage('');
    try {
      const id = profile?.accountId;
      try { await signOut(); } finally { if (id) await onBeforeSignOut?.(id); }
    } catch {
      setMessage('Local access ended; provider sign-out or cache cleanup could not be confirmed.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel account" aria-labelledby="account-title">
    <h2 id="account-title">Reporter account</h2>
    {profile && <>
      <p>{profile.authenticated ? 'Signed in for this session.' : 'Local-only profile — not authenticated. Reconnect and sign in to send reports.'}</p>
      <button type="button" className="secondary" disabled={busy} onClick={() => void logout()}>Sign out / lock local profile</button>
    </>}
    {!profile?.authenticated && (authConfigured ? <>
      <form onSubmit={submit} aria-label={creating ? 'Create an account' : 'Sign in'}>
        <div className="field-row">
          <label>Email<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
          <label>Password<input key={creating ? 'new' : 'current'} type="password" autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} required /></label>
          {creating && <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} value={confirmation} onChange={e => setConfirmation(e.target.value)} required /></label>}
          <button type="submit" disabled={busy || !online}>{creating ? (busy ? 'Creating account…' : 'Create account') : (busy ? 'Signing in…' : 'Sign in')}</button>
        </div>
        {creating ? <p className="muted">Use at least 8 characters for your password.</p> : <>
          <label className="check-line"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />Keep local profile across reloads in this tab (private device only)</label>
          <p className="muted">Local-only access is not authentication or encryption. Anyone with access to this browser profile may inspect local data. Never enable on a shared device; sign out to lock the UI.</p>
        </>}
      </form>
      <button type="button" className="secondary" disabled={busy} onClick={changeMode}>{creating ? 'Back to sign in' : 'Create an account'}</button>
      {!online && <p className="muted">Reconnect to sign in or create an account.</p>}
    </> : <p className="muted">Account sign-in is not configured.</p>)}
    <p role="status">{message}</p>
  </section>;
}

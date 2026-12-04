import { liveQuery } from 'dexie';
import { useEffect, useState, type FormEvent } from 'react';
import { getWallet, listSurfSessions, recordSurfSession, type SurfSession } from './surfDatabase';
import { syncSurfSessions } from './syncSessions';
import { subscribeToSession } from '../auth/session';

export default function SurfSessions({ account }: { account: string | null }) {
  const [spot, setSpot] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [notes, setNotes] = useState('');
  const [sessions, setSessions] = useState<SurfSession[]>([]);
  const [tokens, setTokens] = useState(0);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const run = () => { void syncSurfSessions().catch(() => undefined); };
    run(); window.addEventListener('online', run); const unsubscribe = subscribeToSession(run);
    return () => { window.removeEventListener('online', run); unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!account) return;
    const subscription = liveQuery(async () => ({
      sessions: await listSurfSessions(account), wallet: await getWallet(account),
    })).subscribe({
      next: result => { setSessions(result.sessions); setTokens(result.wallet.tokens); },
      error: () => setMessage('Could not load your local surf log.'),
    });
    return () => subscription.unsubscribe();
  }, [account]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || saving) return;
    setSaving(true);
    try {
      const result = await recordSurfSession(account, { spot, minutes: Number(minutes), notes });
      void syncSurfSessions().catch(() => undefined);
      setMessage(`Session saved. You earned ${result.tokensEarned} tokens.`);
      setSpot(''); setMinutes('60'); setNotes('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save your session.');
    } finally { setSaving(false); }
  }

  return <section className="panel" aria-labelledby="surf-log-title">
    <p className="eyebrow dark">AFTER YOUR SESSION</p>
    <h2 id="surf-log-title">Your surf log</h2>
    <p>Record a session to earn one game token for every 10 complete minutes in the water.</p>
    <p>Tokens are play points stored on this device; they have no cash value and cannot currently buy Decathlon products.</p>
    {!account ? <p>Sign in to save your sessions and tokens on this device.</p> : <>
      <p><strong>{tokens} tokens</strong> available for offline games.</p>
      <form onSubmit={onSubmit}>
        <label>Surf spot<input value={spot} onChange={e => setSpot(e.target.value)} maxLength={100} required /></label>
        <label>Minutes in the water<input type="number" min="10" max="600" step="1" value={minutes} onChange={e => setMinutes(e.target.value)} required /></label>
        <label>Session notes (optional)<textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={500} /></label>
        <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save session'}</button>
      </form>
      <p role="status">{message}</p>
      {sessions.length > 0 && <><h3>Recent sessions</h3><ul>{sessions.slice(0, 5).map(session => <li key={session.sessionId}>{session.spot} · {session.minutes} min · +{session.tokensEarned} tokens · {new Date(session.recordedAt).toLocaleDateString()} · {session.syncedAt ? 'Saved to account' : 'On this device, awaiting sync'}</li>)}</ul></>}
    </>}
  </section>;
}

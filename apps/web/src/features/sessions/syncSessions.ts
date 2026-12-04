import { getSyncSession } from '../auth/session';
import { listSurfSessions, surfDatabase } from './surfDatabase';

// Local entries remain authoritative for the wallet. Server receipts synchronize
// session history only; they do not award or transfer game tokens.
export async function syncSurfSessions(): Promise<void> {
  const initial = await getSyncSession();
  if (!initial || !navigator.onLine) return;
  const sessions = await listSurfSessions(initial.accountId);
  for (const entry of sessions.filter(item => !item.syncedAt)) {
    const active = await getSyncSession();
    if (!active || active.accountId !== initial.accountId || !navigator.onLine) return;
    const response = await fetch('/api/surf/sessions', {
      method: 'POST', signal: AbortSignal.timeout(10000), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${active.accessToken}`, 'Idempotency-Key': entry.sessionId },
      body: JSON.stringify({ clientId: entry.sessionId, spot: entry.spot, minutes: entry.minutes, notes: entry.notes, recordedAt: entry.recordedAt }),
    });
    if (!response.ok) continue;
    const receipt: unknown = await response.json();
    if (typeof receipt !== 'object' || receipt === null || !('session' in receipt)) continue;
    const session = receipt.session;
    if (typeof session !== 'object' || session === null || !('clientId' in session) || session.clientId !== entry.sessionId) continue;
    const current = await getSyncSession();
    if (!current || current.accountId !== initial.accountId) return;
    await surfDatabase.sessions.update([initial.accountId, entry.sessionId], { syncedAt: new Date().toISOString() });
  }
}

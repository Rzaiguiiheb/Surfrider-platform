import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordSurfSession, surfDatabase } from './surfDatabase';
import { syncSurfSessions } from './syncSessions';
import { getSyncSession } from '../auth/session';
vi.mock('../auth/session', () => ({ getSyncSession: vi.fn() }));

afterEach(async () => { await surfDatabase.delete(); vi.unstubAllGlobals(); vi.clearAllMocks(); });
describe('surf-session sync', () => {
  it('retains failed entries and marks acknowledged sessions without changing tokens', async () => {
    vi.stubGlobal('navigator', { onLine: true });
    vi.mocked(getSyncSession).mockResolvedValue({ accountId: 'user-a', accessToken: 'token' });
    const row = await recordSurfSession('user-a', { spot: 'Marsa', minutes: 60 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(new Response(JSON.stringify({ session: { clientId: row.sessionId } }), { status: 201 })));
    await syncSurfSessions();
    expect((await surfDatabase.sessions.get(['user-a', row.sessionId]))?.syncedAt).toBeUndefined();
    await syncSurfSessions();
    expect((await surfDatabase.sessions.get(['user-a', row.sessionId]))?.syncedAt).toBeDefined();
    expect((await surfDatabase.wallets.get('user-a'))?.tokens).toBe(6);
  });
});

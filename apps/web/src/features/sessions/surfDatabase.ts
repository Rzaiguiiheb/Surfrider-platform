import Dexie, { type Table } from 'dexie';

export interface SurfSession {
  accountId: string;
  sessionId: string;
  spot: string;
  minutes: number;
  notes: string;
  tokensEarned: number;
  recordedAt: string;
  syncedAt?: string;
}

export interface SurfWallet { accountId: string; tokens: number }

export class SurfDatabase extends Dexie {
  sessions!: Table<SurfSession, [string, string]>;
  wallets!: Table<SurfWallet, string>;

  constructor(name = 'ocean-pulse-surf') {
    super(name);
    this.version(1).stores({
      sessions: '&[accountId+sessionId], accountId, recordedAt',
      wallets: '&accountId',
    });
  }
}

export const surfDatabase = new SurfDatabase();

export async function getWallet(accountId: string, database = surfDatabase): Promise<SurfWallet> {
  if (!accountId.trim()) throw new Error('Sign in to use your surf tokens.');
  return (await database.wallets.get(accountId)) ?? { accountId, tokens: 0 };
}

export async function listSurfSessions(accountId: string, database = surfDatabase): Promise<SurfSession[]> {
  if (!accountId.trim()) return [];
  const sessions = await database.sessions.where('accountId').equals(accountId).toArray();
  return sessions.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
}

export async function recordSurfSession(
  accountId: string,
  input: { spot: string; minutes: number; notes?: string },
  database = surfDatabase,
): Promise<SurfSession> {
  if (!accountId.trim()) throw new Error('Sign in to log a surf session.');
  const spot = input.spot.trim();
  if (!spot || spot.length > 100) throw new Error('Enter a surf spot (up to 100 characters).');
  if (!Number.isInteger(input.minutes) || input.minutes < 10 || input.minutes > 600) {
    throw new Error('Enter a whole number of minutes between 10 and 600.');
  }
  const notes = (input.notes ?? '').trim();
  if (notes.length > 500) throw new Error('Notes must be 500 characters or less.');
  const session: SurfSession = {
    accountId, sessionId: crypto.randomUUID(), spot, minutes: input.minutes, notes,
    tokensEarned: Math.floor(input.minutes / 10), recordedAt: new Date().toISOString(),
  };
  await database.transaction('rw', database.sessions, database.wallets, async () => {
    const wallet = await getWallet(accountId, database);
    await database.sessions.add(session);
    await database.wallets.put({ accountId, tokens: wallet.tokens + session.tokensEarned });
  });
  return session;
}

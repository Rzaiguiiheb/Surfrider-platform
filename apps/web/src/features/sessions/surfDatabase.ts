import Dexie, { type Table } from 'dexie';

export const POINTS_PER_SURF_MINUTES = 10;
export const COUPON_MILESTONE_POINTS = 10_000;
export const REWARD_COUPON_DISCOUNT_PERCENT = 10;
export const REWARD_COUPON_VALIDITY_DAYS = 30;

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

export interface SurfWallet {
  accountId: string;
  tokens: number;
  lifetimeTokens: number;
}

export interface RewardCoupon {
  accountId: string;
  milestonePoints: number;
  code: string;
  discountPercent: number;
  issuedAt: string;
  expiresAt: string;
  redeemedAt?: string;
}

export class SurfDatabase extends Dexie {
  sessions!: Table<SurfSession, [string, string]>;
  wallets!: Table<SurfWallet, string>;
  coupons!: Table<RewardCoupon, [string, number]>;

  constructor(name = 'ocean-pulse-surf') {
    super(name);
    this.version(1).stores({
      sessions: '&[accountId+sessionId], accountId, recordedAt',
      wallets: '&accountId',
    });
    this.version(2).stores({
      sessions: '&[accountId+sessionId], accountId, recordedAt',
      wallets: '&accountId',
      coupons: '&[accountId+milestonePoints], &code, accountId, expiresAt',
    }).upgrade(async transaction => {
      await transaction.table('wallets').toCollection().modify((wallet: { tokens?: number; lifetimeTokens?: number }) => {
        if (!Number.isSafeInteger(wallet.lifetimeTokens)) wallet.lifetimeTokens = wallet.tokens ?? 0;
      });
    });
  }
}

export const surfDatabase = new SurfDatabase();

export async function getWallet(accountId: string, database = surfDatabase): Promise<SurfWallet> {
  if (!accountId.trim()) throw new Error('Sign in to use your surf points.');
  const wallet = await database.wallets.get(accountId);
  return wallet
    ? { ...wallet, lifetimeTokens: Number.isSafeInteger(wallet.lifetimeTokens) ? wallet.lifetimeTokens : wallet.tokens }
    : { accountId, tokens: 0, lifetimeTokens: 0 };
}

export async function listSurfSessions(accountId: string, database = surfDatabase): Promise<SurfSession[]> {
  if (!accountId.trim()) return [];
  const sessions = await database.sessions.where('accountId').equals(accountId).toArray();
  return sessions.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
}

export async function listRewardCoupons(accountId: string, database = surfDatabase): Promise<RewardCoupon[]> {
  if (!accountId.trim()) return [];
  const coupons = await database.coupons.where('accountId').equals(accountId).toArray();
  return coupons.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
}

function createRewardCoupon(accountId: string, milestonePoints: number, issuedAt: Date): RewardCoupon {
  const expiresAt = new Date(issuedAt.getTime() + REWARD_COUPON_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
  return {
    accountId,
    milestonePoints,
    code: `SURF-${crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`,
    discountPercent: REWARD_COUPON_DISCOUNT_PERCENT,
    issuedAt: issuedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };
}

export async function recordSurfSession(
  accountId: string,
  input: { spot: string; minutes: number; notes?: string },
  database = surfDatabase,
): Promise<SurfSession & { rewardCouponsIssued: RewardCoupon[] }> {
  if (!accountId.trim()) throw new Error('Sign in to log a surf session.');
  const spot = input.spot.trim();
  if (!spot || spot.length > 100) throw new Error('Enter a surf spot (up to 100 characters).');
  if (!Number.isInteger(input.minutes) || input.minutes < POINTS_PER_SURF_MINUTES || input.minutes > 600) {
    throw new Error('Enter a whole number of minutes between 10 and 600.');
  }
  const notes = (input.notes ?? '').trim();
  if (notes.length > 500) throw new Error('Notes must be 500 characters or less.');

  const recordedAt = new Date();
  const tokensEarned = Math.floor(input.minutes / POINTS_PER_SURF_MINUTES);
  const session: SurfSession = {
    accountId, sessionId: crypto.randomUUID(), spot, minutes: input.minutes, notes,
    tokensEarned, recordedAt: recordedAt.toISOString(),
  };

  const rewardCouponsIssued = await database.transaction('rw', database.sessions, database.wallets, database.coupons, async () => {
    const wallet = await getWallet(accountId, database);
    const previousLifetime = wallet.lifetimeTokens;
    const nextLifetime = previousLifetime + tokensEarned;
    await database.sessions.add(session);
    await database.wallets.put({
      accountId,
      tokens: wallet.tokens + tokensEarned,
      lifetimeTokens: nextLifetime,
    });

    const issued: RewardCoupon[] = [];
    const highestMilestone = Math.floor(nextLifetime / COUPON_MILESTONE_POINTS) * COUPON_MILESTONE_POINTS;
    for (let milestone = COUPON_MILESTONE_POINTS; milestone <= highestMilestone; milestone += COUPON_MILESTONE_POINTS) {
      if (milestone <= previousLifetime) continue;
      if (await database.coupons.get([accountId, milestone])) continue;
      const coupon = createRewardCoupon(accountId, milestone, recordedAt);
      await database.coupons.add(coupon);
      issued.push(coupon);
    }
    return issued;
  });

  return { ...session, rewardCouponsIssued };
}

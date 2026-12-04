import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { COUPON_MILESTONE_POINTS, getWallet, listRewardCoupons, listSurfSessions, recordSurfSession, SurfDatabase } from './surfDatabase';

const databases: SurfDatabase[] = [];
function makeDatabase() {
  const database = new SurfDatabase(`surf-test-${crypto.randomUUID()}`);
  databases.push(database);
  return database;
}
afterEach(async () => { await Promise.all(databases.splice(0).map(database => database.delete())); });

describe('surf sessions and reward points', () => {
  it('awards one point per complete ten minutes and tracks lifetime points separately', async () => {
    const database = makeDatabase();
    await recordSurfSession('a', { spot: ' La Marsa ', minutes: 65 }, database);
    await recordSurfSession('a', { spot: 'Hammamet', minutes: 20, notes: 'Good waves' }, database);
    await recordSurfSession('b', { spot: 'Biarritz', minutes: 10 }, database);
    expect(await getWallet('a', database)).toMatchObject({ tokens: 8, lifetimeTokens: 8 });
    expect(await getWallet('b', database)).toMatchObject({ tokens: 1, lifetimeTokens: 1 });
    expect(await listSurfSessions('a', database)).toHaveLength(2);
    expect((await listSurfSessions('b', database))[0]?.spot).toBe('Biarritz');
    database.close();
    await database.open();
    expect(await getWallet('a', database)).toMatchObject({ tokens: 8, lifetimeTokens: 8 });
  });

  it('issues a unique 10% reward code when lifetime points reach 10,000', async () => {
    const database = makeDatabase();
    await database.wallets.put({ accountId: 'a', tokens: 9999, lifetimeTokens: 9999 });
    const result = await recordSurfSession('a', { spot: 'La Marsa', minutes: 10 }, database);
    const coupons = await listRewardCoupons('a', database);
    expect(result.tokensEarned).toBe(1);
    expect(result.rewardCouponsIssued).toHaveLength(1);
    expect(coupons).toHaveLength(1);
    expect(coupons[0]).toMatchObject({
      accountId: 'a',
      milestonePoints: COUPON_MILESTONE_POINTS,
      discountPercent: 10,
    });
    expect(coupons[0]?.code).toMatch(/^SURF-[A-F0-9]{10}$/);
    expect(Date.parse(coupons[0]!.expiresAt) - Date.parse(coupons[0]!.issuedAt)).toBe(30 * 24 * 60 * 60 * 1000);
    expect(await getWallet('a', database)).toMatchObject({ tokens: 10000, lifetimeTokens: 10000 });
  });

  it('does not issue the same milestone coupon more than once', async () => {
    const database = makeDatabase();
    await database.wallets.put({ accountId: 'a', tokens: 9999, lifetimeTokens: 9999 });
    const first = await recordSurfSession('a', { spot: 'La Marsa', minutes: 10 }, database);
    const second = await recordSurfSession('a', { spot: 'Hammamet', minutes: 10 }, database);
    expect(first.rewardCouponsIssued).toHaveLength(1);
    expect(second.rewardCouponsIssued).toHaveLength(0);
    expect(await listRewardCoupons('a', database)).toHaveLength(1);
  });

  it('keeps points and coupons independent between accounts', async () => {
    const database = makeDatabase();
    await database.wallets.put({ accountId: 'a', tokens: 10000, lifetimeTokens: 10000 });
    await database.wallets.put({ accountId: 'b', tokens: 0, lifetimeTokens: 0 });
    await recordSurfSession('a', { spot: 'La Marsa', minutes: 10 }, database);
    expect(await listRewardCoupons('a', database)).toHaveLength(1);
    expect(await listRewardCoupons('b', database)).toHaveLength(0);
    expect(await getWallet('b', database)).toMatchObject({ tokens: 0, lifetimeTokens: 0 });
  });

  it('rejects invalid logs without awarding points', async () => {
    const database = makeDatabase();
    await expect(recordSurfSession('a', { spot: ' ', minutes: 60 }, database)).rejects.toThrow();
    await expect(recordSurfSession('a', { spot: 'Marsa', minutes: 9 }, database)).rejects.toThrow();
    await expect(recordSurfSession('a', { spot: 'Marsa', minutes: 60.5 }, database)).rejects.toThrow();
    await expect(recordSurfSession('', { spot: 'Marsa', minutes: 60 }, database)).rejects.toThrow();
    expect(await getWallet('a', database)).toMatchObject({ tokens: 0, lifetimeTokens: 0 });
    expect(await listSurfSessions('a', database)).toHaveLength(0);
    expect(await listRewardCoupons('a', database)).toHaveLength(0);
  });
});

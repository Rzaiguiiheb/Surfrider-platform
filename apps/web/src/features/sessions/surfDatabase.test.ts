import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { getWallet, listSurfSessions, recordSurfSession, SurfDatabase } from './surfDatabase';

const databases: SurfDatabase[] = [];
function makeDatabase() {
  const database = new SurfDatabase(`surf-test-${crypto.randomUUID()}`);
  databases.push(database);
  return database;
}
afterEach(async () => { await Promise.all(databases.splice(0).map(database => database.delete())); });

describe('surf sessions and tokens', () => {
  it('persists sessions and awards whole tokens independently by account', async () => {
    const database = makeDatabase();
    await recordSurfSession('a', { spot: ' La Marsa ', minutes: 65 }, database);
    await recordSurfSession('a', { spot: 'Hammamet', minutes: 20, notes: 'Good waves' }, database);
    await recordSurfSession('b', { spot: 'Biarritz', minutes: 10 }, database);
    expect((await getWallet('a', database)).tokens).toBe(8);
    expect((await getWallet('b', database)).tokens).toBe(1);
    expect(await listSurfSessions('a', database)).toHaveLength(2);
    expect((await listSurfSessions('b', database))[0]?.spot).toBe('Biarritz');
    database.close();
    await database.open();
    expect((await getWallet('a', database)).tokens).toBe(8);
  });

  it('rejects invalid logs without awarding tokens', async () => {
    const database = makeDatabase();
    await expect(recordSurfSession('a', { spot: ' ', minutes: 60 }, database)).rejects.toThrow();
    await expect(recordSurfSession('a', { spot: 'Marsa', minutes: 9 }, database)).rejects.toThrow();
    await expect(recordSurfSession('a', { spot: 'Marsa', minutes: 60.5 }, database)).rejects.toThrow();
    await expect(recordSurfSession('', { spot: 'Marsa', minutes: 60 }, database)).rejects.toThrow();
    expect((await getWallet('a', database)).tokens).toBe(0);
    expect(await listSurfSessions('a', database)).toHaveLength(0);
  });
});

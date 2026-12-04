import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { SurfDatabase, recordSurfSession } from '../sessions/surfDatabase';
import { colorForNumber, playPracticeDice, playPracticeWheel, rollDice, rotationForNumber, spinRoulette, wheelNumbers, wheelStep } from './rouletteGame';

const databases: SurfDatabase[] = [];
function database() {
  const db = new SurfDatabase(`roulette-test-${crypto.randomUUID()}`);
  databases.push(db);
  return db;
}
afterEach(async () => { await Promise.all(databases.splice(0).map(db => db.delete())); });

describe('offline games', () => {
  it('uses a standard 37-number wheel with zero green', () => {
    const colors = Array.from({ length: 37 }, (_, n) => colorForNumber(n));
    expect(colors.filter(c => c === 'red')).toHaveLength(18);
    expect(colors.filter(c => c === 'black')).toHaveLength(18);
    expect(colors[0]).toBe('green');
  });
  it('rotates each numbered pocket to the pointer from any previous spin', () => {
    expect(new Set(wheelNumbers).size).toBe(37);
    let rotation = 0;
    for (const [index, number] of wheelNumbers.entries()) {
      const next = rotationForNumber(rotation, number);
      expect(next - rotation).toBeGreaterThanOrEqual(1440);
      const alignment = (next + index * wheelStep) % 360;
      expect(Math.min(alignment, 360 - alignment)).toBeCloseTo(0, 8);
      rotation = next;
    }
  });
  it('settles practice rounds without an account or wallet', () => {
    expect(playPracticeWheel(12, 'red', 1, () => 1)).toEqual({ number: 1, color: 'red', won: true, balance: 13 });
    expect(playPracticeWheel(12, 'red', 2, () => 0)).toMatchObject({ color: 'green', won: false, balance: 10 });
    expect(playPracticeDice(12, 'high', 2, () => 6)).toMatchObject({ won: true, balance: 14 });
    expect(() => playPracticeWheel(0, 'red', 1, () => 1)).toThrow('Not enough tokens.');
  });
  it('spends and awards real local session tokens, including zero loss', async () => {
    const db = database();
    await recordSurfSession('a', { spot: 'Beach', minutes: 100 }, db);
    expect(await spinRoulette('a', 'red', 4, db, () => 1)).toMatchObject({ won: true, balance: 14 });
    expect(await spinRoulette('a', 'red', 4, db, () => 0)).toMatchObject({ won: false, balance: 10 });
    expect(await rollDice('a', 'high', 3, db, () => 6)).toMatchObject({ won: true, balance: 13 });
    expect(await rollDice('a', 'low', 3, db, () => 6)).toMatchObject({ won: false, balance: 10 });
    expect(await db.wallets.get('a')).toEqual({ accountId: 'a', tokens: 10 });
    expect(await db.wallets.get('b')).toBeUndefined();
  });
  it('rejects invalid wagers and cannot double-spend under concurrent play', async () => {
    const db = database();
    await db.wallets.put({ accountId: 'a', tokens: 5 });
    await expect(spinRoulette('a', 'red', -1, db)).rejects.toThrow();
    await expect(rollDice('a', 'high', 1.5, db)).rejects.toThrow();
    const outcomes = await Promise.allSettled([
      spinRoulette('a', 'red', 5, db, () => 0),
      rollDice('a', 'high', 5, db, () => 1),
    ]);
    expect(outcomes.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect((await db.wallets.get('a'))?.tokens).toBe(0);
  });
});

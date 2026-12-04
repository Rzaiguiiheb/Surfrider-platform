import { surfDatabase, type SurfDatabase } from '../sessions/surfDatabase';

export type RouletteColor = 'red' | 'black';
const redNumbers = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export function colorForNumber(number: number): RouletteColor | 'green' {
  if (!Number.isInteger(number) || number < 0 || number > 36) throw new Error('Invalid roulette number.');
  return number === 0 ? 'green' : redNumbers.has(number) ? 'red' : 'black';
}

function randomOutcome(sides: number): number {
  const numbers = new Uint32Array(1);
  // Reject the small tail to keep every outcome equally likely.
  const limit = Math.floor(0x100000000 / sides) * sides;
  do { crypto.getRandomValues(numbers); } while (numbers[0]! >= limit);
  return numbers[0]! % sides;
}

export async function spinRoulette(
  accountId: string,
  choice: RouletteColor,
  wager: number,
  database: SurfDatabase = surfDatabase,
  draw: () => number = () => randomOutcome(37),
): Promise<{ number: number; color: RouletteColor | 'green'; won: boolean; balance: number }> {
  if (!accountId.trim()) throw new Error('Sign in to play.');
  if (choice !== 'red' && choice !== 'black') throw new Error('Choose red or black.');
  if (!Number.isSafeInteger(wager) || wager <= 0) throw new Error('Enter a positive whole-number wager.');
  return database.transaction('rw', database.wallets, async () => {
    const wallet = await database.wallets.get(accountId);
    const balance = wallet?.tokens ?? 0;
    if (wager > balance) throw new Error('Not enough tokens. Log a surf session to earn more.');
    const number = draw();
    const color = colorForNumber(number);
    const won = choice === color;
    const next = balance - wager + (won ? wager * 2 : 0);
    if (!Number.isSafeInteger(next)) throw new Error('Token balance is too large.');
    await database.wallets.put({ accountId, tokens: next });
    return { number, color, won, balance: next };
  });
}

export async function rollDice(
  accountId: string,
  choice: 'low' | 'high',
  wager: number,
  database: SurfDatabase = surfDatabase,
  draw: () => number = () => randomOutcome(6) + 1,
): Promise<{ number: number; won: boolean; balance: number }> {
  if (!accountId.trim()) throw new Error('Sign in to play.');
  if (choice !== 'low' && choice !== 'high') throw new Error('Choose low or high.');
  if (!Number.isSafeInteger(wager) || wager <= 0) throw new Error('Enter a positive whole-number wager.');
  return database.transaction('rw', database.wallets, async () => {
    const wallet = await database.wallets.get(accountId);
    const balance = wallet?.tokens ?? 0;
    if (wager > balance) throw new Error('Not enough tokens. Log a surf session to earn more.');
    const number = draw();
    if (!Number.isInteger(number) || number < 1 || number > 6) throw new Error('Invalid die roll.');
    const won = choice === (number <= 3 ? 'low' : 'high');
    const next = balance - wager + (won ? wager * 2 : 0);
    if (!Number.isSafeInteger(next)) throw new Error('Token balance is too large.');
    await database.wallets.put({ accountId, tokens: next });
    return { number, won, balance: next };
  });
}

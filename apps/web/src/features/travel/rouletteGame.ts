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

export const wheelNumbers = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;
export const wheelStep = 360 / wheelNumbers.length;

export function rotationForNumber(previous: number, number: number): number {
  const index = wheelNumbers.findIndex(value => value === number);
  if (index < 0) throw new Error('Invalid roulette number.');
  const target = (360 - index * wheelStep) % 360;
  return previous + 4 * 360 + (target - (previous % 360) + 360) % 360;
}

function validateWager(wager: number) {
  if (!Number.isSafeInteger(wager) || wager <= 0) throw new Error('Enter a positive whole-number wager.');
}

function settle(balance: number, wager: number, won: boolean) {
  const next = balance - wager + (won ? wager * 2 : 0);
  if (!Number.isSafeInteger(next)) throw new Error('Token balance is too large.');
  return next;
}

export function playPracticeWheel(
  balance: number, choice: RouletteColor, wager: number, draw = () => randomOutcome(37),
) {
  if (choice !== 'red' && choice !== 'black') throw new Error('Choose red or black.');
  validateWager(wager);
  if (wager > balance) throw new Error('Not enough tokens.');
  const number = draw();
  const color = colorForNumber(number);
  const won = choice === color;
  return { number, color, won, balance: settle(balance, wager, won) };
}

export function playPracticeDice(
  balance: number, choice: 'low' | 'high', wager: number, draw = () => randomOutcome(6) + 1,
) {
  if (choice !== 'low' && choice !== 'high') throw new Error('Choose low or high.');
  validateWager(wager);
  if (wager > balance) throw new Error('Not enough tokens.');
  const number = draw();
  if (!Number.isInteger(number) || number < 1 || number > 6) throw new Error('Invalid die roll.');
  const won = choice === (number <= 3 ? 'low' : 'high');
  return { number, won, balance: settle(balance, wager, won) };
}

export async function spinRoulette(
  accountId: string,
  choice: RouletteColor,
  wager: number,
  database: SurfDatabase = surfDatabase,
  draw: () => number = () => randomOutcome(37),
): Promise<{ number: number; color: RouletteColor | 'green'; won: boolean; balance: number }> {
  if (!accountId.trim()) throw new Error('Sign in to play.');
  return database.transaction('rw', database.wallets, async () => {
    const wallet = await database.wallets.get(accountId);
    const result = playPracticeWheel(wallet?.tokens ?? 0, choice, wager, draw);
    await database.wallets.put({ accountId, tokens: result.balance });
    return result;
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
  return database.transaction('rw', database.wallets, async () => {
    const wallet = await database.wallets.get(accountId);
    const result = playPracticeDice(wallet?.tokens ?? 0, choice, wager, draw);
    await database.wallets.put({ accountId, tokens: result.balance });
    return result;
  });
}

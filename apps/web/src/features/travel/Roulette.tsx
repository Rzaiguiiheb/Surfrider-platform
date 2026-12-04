import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { getWallet } from '../sessions/surfDatabase';
import { rollDice, spinRoulette, type RouletteColor } from './rouletteGame';

export default function Roulette({ account }: { account: string | null }) {
  const [balance, setBalance] = useState(0);
  const [choice, setChoice] = useState<RouletteColor>('red');
  const [wager, setWager] = useState('1');
  const [diceChoice, setDiceChoice] = useState<'low' | 'high'>('low');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!account) return;
    const subscription = liveQuery(() => getWallet(account)).subscribe({
      next: wallet => setBalance(wallet?.tokens ?? 0),
      error: () => setMessage('Your local token balance is unavailable.'),
    });
    return () => subscription.unsubscribe();
  }, [account]);

  async function play() {
    if (!account || busy) return;
    setBusy(true);
    try {
      const result = await spinRoulette(account, choice, Number(wager));
      setMessage(`${result.number} ${result.color}. ${result.won ? 'You won!' : 'No win this time.'} Balance: ${result.balance} tokens.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to spin.');
    } finally { setBusy(false); }
  }

  async function playDice() {
    if (!account || busy) return;
    setBusy(true);
    try {
      const result = await rollDice(account, diceChoice, Number(wager));
      setMessage(`Die: ${result.number}. ${result.won ? 'You won!' : 'No win this time.'} Balance: ${result.balance} tokens.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to roll.');
    } finally { setBusy(false); }
  }

  return <div>
    <h3>Offline roulette</h3>
    <p>Play with tokens earned by logging surf sessions. Choose red or black: a win returns twice your wager; green zero loses.</p>
    <p>For fun only: tokens are local to this browser, have no cash value and cannot currently buy or redeem Decathlon products.</p>
    {!account ? <p>Sign in and enable your local profile to save tokens and play offline.</p> : <>
      <p><strong>Balance: {balance} tokens</strong></p>
      <div className="field-row">
        <label>Color<select value={choice} onChange={event => setChoice(event.target.value as RouletteColor)}><option value="red">Red</option><option value="black">Black</option></select></label>
        <label>Wager<input type="number" min="1" step="1" max={balance} value={wager} onChange={event => setWager(event.target.value)} /></label>
        <button disabled={busy || balance < 1} onClick={() => void play()}>Spin roulette</button>
      </div>
      <h3>High or low dice</h3>
      <p>Pick low (1–3) or high (4–6). A win returns twice your wager. Both games use the wager above.</p>
      <div className="field-row"><label>Pick<select value={diceChoice} onChange={event => setDiceChoice(event.target.value as 'low' | 'high')}><option value="low">Low (1–3)</option><option value="high">High (4–6)</option></select></label><button disabled={busy || balance < 1} onClick={() => void playDice()}>Roll dice</button></div>
      {balance < 1 && <p>Log a surf session to earn tokens.</p>}
    </>}
    <p role="status">{message}</p>
  </div>;
}

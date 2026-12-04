import { useEffect, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { getWallet } from '../sessions/surfDatabase';
import { colorForNumber, playPracticeDice, playPracticeWheel, rollDice, rotationForNumber, spinRoulette, wheelNumbers, wheelStep, type RouletteColor } from './rouletteGame';
import './roulette.css';

const practiceStart = 12;
const spinDuration = 1650;
const colors = { red: '#a5243d', black: '#14273e', green: '#14735e' };
const pointAt = (angle: number, radius: number) => {
  const rad = angle * Math.PI / 180;
  return [180 + Math.sin(rad) * radius, 180 - Math.cos(rad) * radius] as const;
};
const pockets = wheelNumbers.map((number, index) => {
  const angle = index * wheelStep;
  const start = pointAt(angle - wheelStep / 2, 172);
  const end = pointAt(angle + wheelStep / 2, 172);
  return { number, angle, fill: colors[colorForNumber(number)], path: `M180 180L${start.join(' ')}A172 172 0 0 1 ${end.join(' ')}Z` };
});

export default function Roulette({ account }: { account: string | null }) {
  const [wallet, setWallet] = useState(0);
  const [practiceBalance, setPracticeBalance] = useState(practiceStart);
  const [mode, setMode] = useState<'practice' | 'surf'>('practice');
  const [choice, setChoice] = useState<RouletteColor>('red');
  const [wager, setWager] = useState('1');
  const [diceChoice, setDiceChoice] = useState<'low' | 'high'>('low');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState<'wheel' | 'dice' | null>(null);
  const [rotation, setRotation] = useState(0);
  const [landed, setLanded] = useState<number | null>(null);
  const [lockedBalance, setLockedBalance] = useState<number | null>(null);
  const busy = useRef(false);
  const mounted = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const usingSurf = mode === 'surf' && account !== null;
  const balance = usingSurf ? wallet : practiceBalance;
  const wagerAmount = Number(wager);
  const canPlay = !working && Number.isSafeInteger(wagerAmount) && wagerAmount >= 1 && wagerAmount <= balance;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    if (!account) return;
    const subscription = liveQuery(() => getWallet(account)).subscribe({
      next: value => setWallet(value.tokens),
      error: () => setMessage('Your local surf-token balance is unavailable. Practice mode still works.'),
    });
    return () => subscription.unsubscribe();
  }, [account]);

  function finish() {
    busy.current = false;
    setWorking(null);
    setLockedBalance(null);
  }

  async function play(game: 'wheel' | 'dice') {
    if (!canPlay || busy.current) return;
    busy.current = true;
    setLockedBalance(balance);
    setWorking(game);
    setMessage(game === 'wheel' ? 'Spinning the wheel…' : 'Rolling the die…');
    try {
      if (game === 'wheel') {
        const result = usingSurf
          ? await spinRoulette(account, choice, wagerAmount)
          : playPracticeWheel(balance, choice, wagerAmount);
        if (!mounted.current) return;
        setLanded(null);
        setRotation(previous => rotationForNumber(previous, result.number));
        const reveal = () => {
          if (!mounted.current) return;
          if (!usingSurf) setPracticeBalance(result.balance);
          setLanded(result.number);
          setMessage(`Landed on ${result.number} ${result.color}. ${result.won ? 'You won!' : 'No win this time.'} Balance: ${result.balance} points.`);
          finish();
        };
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) reveal();
        else timer.current = setTimeout(reveal, spinDuration);
      } else {
        const result = usingSurf
          ? await rollDice(account, diceChoice, wagerAmount)
          : playPracticeDice(balance, diceChoice, wagerAmount);
        if (!mounted.current) return;
        if (!usingSurf) setPracticeBalance(result.balance);
        setMessage(`Rolled ${result.number}. ${result.won ? 'You won!' : 'No win this time.'} Balance: ${result.balance} points.`);
        finish();
      }
    } catch (error) {
      if (!mounted.current) return;
      setMessage(error instanceof Error ? error.message : 'Unable to play this round.');
      finish();
    }
  }

  return <section id="travel-wheel" className="crossing-wheel-game" aria-labelledby="crossing-wheel-title">
    <div className="crossing-wheel-stage" aria-hidden="true">
      <svg className="crossing-wheel-disc" viewBox="0 0 360 360" style={{ transform: `rotate(${rotation}deg)`, transitionDuration: `${spinDuration}ms` }}>
        <circle cx="180" cy="180" r="176" fill="#e4b778"/>
        {pockets.map(({ number, angle, fill, path }) => <g key={number}>
          <path d={path} fill={fill} stroke="#f6dbb0" strokeWidth="0.7"/>
          <text x="180" y="38" transform={`rotate(${angle} 180 180)`} textAnchor="middle" fill="white" fontSize="13" fontWeight="800">{number}</text>
        </g>)}
        <circle className="crossing-wheel-center" cx="180" cy="180" r="118" fill="#0a2350" stroke="#e4b778" strokeWidth="3"/>
        <circle cx="180" cy="180" r="101" fill="none" stroke="#417c9b" strokeWidth="1"/>
      </svg>
      <span className="crossing-wheel-pointer"/>
      <span className="crossing-wheel-hub">{landed ?? <img src="/ocean-pulse.svg" alt="SurfQuest logo"/>}</span>
    </div>
    <div>
      <h3 id="crossing-wheel-title">Offline roulette</h3>
      <p>Pick red or black and spin. A match returns twice your stake; green zero loses.</p>
      {account && <label>Points to use<select value={mode} disabled={working !== null} onChange={event => { setMode(event.target.value as 'practice' | 'surf'); setWager('1'); setMessage(''); }}><option value="practice">Practice points</option><option value="surf">Surf tokens</option></select></label>}
      <p><strong>{usingSurf ? 'Surf token balance' : 'Practice balance'}: {lockedBalance ?? balance}</strong></p>
      <div className="field-row">
        <label>Color<select value={choice} disabled={working !== null} onChange={event => setChoice(event.target.value as RouletteColor)}><option value="red">Red</option><option value="black">Black</option></select></label>
        <label>Stake<input type="number" min="1" step="1" max={Math.max(1, balance)} disabled={working !== null} value={wager} onChange={event => setWager(event.target.value)}/></label>
        <button type="button" disabled={!canPlay} onClick={() => void play('wheel')}>{working === 'wheel' ? 'Spinning…' : 'Spin roulette'}</button>
      </div>
      {usingSurf && balance < 1 && <p>Log a surf session to earn tokens, or switch to practice points.</p>}
      {!usingSurf && <button type="button" className="secondary" disabled={working !== null} onClick={() => { setPracticeBalance(practiceStart); setWager('1'); setMessage('Practice points reset.'); }}>Reset practice points</button>}
      <details>
        <summary>High or low dice</summary>
        <p>Pick low (1–3) or high (4–6). Both games use the stake above.</p>
        <div className="field-row"><label>Pick<select value={diceChoice} disabled={working !== null} onChange={event => setDiceChoice(event.target.value as 'low' | 'high')}><option value="low">Low (1–3)</option><option value="high">High (4–6)</option></select></label><button type="button" disabled={!canPlay} onClick={() => void play('dice')}>Roll dice</button></div>
      </details>
      <p className="muted">Practice points and surf tokens are for fun only, with no cash or redemption value.</p>
      <p role="status" className="crossing-wheel-result">{message}</p>
    </div>
  </section>;
}

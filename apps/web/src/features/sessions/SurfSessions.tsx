import { liveQuery } from 'dexie';
import { useEffect, useState, type FormEvent } from 'react';
import {
  COUPON_MILESTONE_POINTS,
  getWallet,
  listRewardCoupons,
  listSurfSessions,
  recordSurfSession,
  type RewardCoupon,
  type SurfSession,
} from './surfDatabase';
import { syncSurfSessions } from './syncSessions';
import { subscribeToSession } from '../auth/session';

export default function SurfSessions({ account }: { account: string | null }) {
  const [spot, setSpot] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [notes, setNotes] = useState('');
  const [sessions, setSessions] = useState<SurfSession[]>([]);
  const [tokens, setTokens] = useState(0);
  const [lifetimePoints, setLifetimePoints] = useState(0);
  const [coupons, setCoupons] = useState<RewardCoupon[]>([]);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const run = () => { void syncSurfSessions().catch(() => undefined); };
    run(); window.addEventListener('online', run); const unsubscribe = subscribeToSession(run);
    return () => { window.removeEventListener('online', run); unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!account) return;
    const subscription = liveQuery(async () => ({
      sessions: await listSurfSessions(account),
      wallet: await getWallet(account),
      coupons: await listRewardCoupons(account),
    })).subscribe({
      next: result => {
        setSessions(result.sessions);
        setTokens(result.wallet.tokens);
        setLifetimePoints(result.wallet.lifetimeTokens);
        setCoupons(result.coupons);
      },
      error: () => setMessage('Could not load your local surf log.'),
    });
    return () => subscription.unsubscribe();
  }, [account]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || saving) return;
    setSaving(true);
    try {
      const result = await recordSurfSession(account, { spot, minutes: Number(minutes), notes });
      void syncSurfSessions().catch(() => undefined);
      const newCoupons = result.rewardCouponsIssued.length;
      setMessage(newCoupons
        ? `Session saved. You earned ${result.tokensEarned} points and unlocked ${newCoupons} reward coupon(s)!`
        : `Session saved. You earned ${result.tokensEarned} Surf Points.`);
      setSpot(''); setMinutes('60'); setNotes('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save your session.');
    } finally { setSaving(false); }
  }

  const progress = lifetimePoints % COUPON_MILESTONE_POINTS;
  const remaining = COUPON_MILESTONE_POINTS - progress;

  return <section className="panel" aria-labelledby="surf-log-title">
    <p className="eyebrow dark">AFTER YOUR SESSION</p>
    <h2 id="surf-log-title">Your surf log</h2>
    <p>Earn <strong>1 Surf Point for every complete 10 minutes</strong> you record in the water. Your lifetime points unlock a guaranteed reward at each 10,000-point milestone.</p>
    <p>Surf Points are not lost through the reward system. They have no cash value.</p>
    <p className="muted surf-prototype-note">Session duration is self-reported in this prototype. Points and reward codes are stored in this browser’s local SurfQuest database; verified surf tracking and cross-device wallet sync are not connected yet.</p>
    {!account ? <p>Sign in to save your sessions and points on this device.</p> : <>
      <div className="metric-grid surf-points-summary">
        <article><strong>{tokens.toLocaleString()}</strong><span>Points available</span></article>
        <article><strong>{lifetimePoints.toLocaleString()}</strong><span>Lifetime points earned</span></article>
      </div>
      <div className="surf-reward-progress">
        <div className="surf-reward-progress-heading"><strong>Next reward coupon</strong><span>{remaining.toLocaleString()} points to go</span></div>
        <progress value={progress} max={COUPON_MILESTONE_POINTS}/>
        <p className="muted">{progress.toLocaleString()} / {COUPON_MILESTONE_POINTS.toLocaleString()} lifetime points</p>
      </div>
      <form onSubmit={onSubmit}>
        <label>Surf spot<input value={spot} onChange={e => setSpot(e.target.value)} maxLength={100} required /></label>
        <label>Minutes in the water<input type="number" min="10" max="600" step="1" value={minutes} onChange={e => setMinutes(e.target.value)} required /></label>
        <label>Session notes (optional)<textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={500} /></label>
        <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save session'}</button>
      </form>
      <p role="status">{message}</p>
      {coupons.length > 0 && <>
        <h3>Your SurfQuest reward coupons</h3>
        <div className="surf-reward-coupons">{coupons.map(coupon => {
          const expired = Date.now() >= Date.parse(coupon.expiresAt);
          return <article className="surf-reward-coupon" key={coupon.code}>
            <div><span className="eyebrow dark">10,000-POINT MILESTONE</span><strong className="surf-coupon-discount">{coupon.discountPercent}% OFF</strong><code>{coupon.code}</code></div>
            <p className="muted">Issued {new Date(coupon.issuedAt).toLocaleDateString()} · Expires {new Date(coupon.expiresAt).toLocaleDateString()}</p>
            <span className={expired ? 'surf-coupon-status expired' : 'surf-coupon-status'}>{expired ? 'Expired' : 'Pending Decathlon activation'}</span>
          </article>;
        })}</div>
        <p className="muted surf-coupon-notice">These are SurfQuest-generated reward codes. They are not accepted by Decathlon checkout yet; Decathlon must approve the promotion and issue or activate the codes before they can reduce a real purchase.</p>
      </>}
      {sessions.length > 0 && <><h3>Recent sessions</h3><ul>{sessions.slice(0, 5).map(session => <li key={session.sessionId}>{session.spot} · {session.minutes} min · +{session.tokensEarned} points · {new Date(session.recordedAt).toLocaleDateString()} · {session.syncedAt ? 'Saved to account' : 'On this device, awaiting sync'}</li>)}</ul></>}
    </>}
  </section>;
}

import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import {
  COUPON_MILESTONE_POINTS,
  getWallet,
  listRewardCoupons,
  type RewardCoupon,
  type SurfWallet,
} from '../sessions/surfDatabase';
import './roulette.css';

export default function RewardWheel({ account }: { account: string | null }) {
  const [wallet, setWallet] = useState<SurfWallet>();
  const [coupons, setCoupons] = useState<RewardCoupon[]>([]);

  useEffect(() => {
    if (!account) { setWallet(undefined); setCoupons([]); return; }
    const subscription = liveQuery(async () => ({
      wallet: await getWallet(account),
      coupons: await listRewardCoupons(account),
    })).subscribe({
      next: value => { setWallet(value.wallet); setCoupons(value.coupons); },
    });
    return () => subscription.unsubscribe();
  }, [account]);

  const lifetimePoints = wallet?.lifetimeTokens ?? 0;
  const progress = lifetimePoints % COUPON_MILESTONE_POINTS;
  const percent = (progress / COUPON_MILESTONE_POINTS) * 100;
  const remaining = COUPON_MILESTONE_POINTS - progress;
  const radius = 76;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - progress / COUPON_MILESTONE_POINTS);

  return <section id="travel-wheel" className="crossing-wheel-game reward-wheel" aria-labelledby="crossing-wheel-title">
    <div className="reward-wheel-stage" aria-label={`${Math.round(percent)} percent progress toward the next 10,000-point reward`}>
      <svg viewBox="0 0 200 200" role="img" aria-hidden="true">
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#c8eefa" strokeWidth="18"/>
        <circle cx="100" cy="100" r={radius} fill="none" stroke="#087fd5" strokeWidth="18" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={offset} transform="rotate(-90 100 100)"/>
        <circle cx="100" cy="100" r="59" fill="#f1fbff" stroke="#b6e6f5" strokeWidth="1.5"/>
        <text x="100" y="91" textAnchor="middle" fill="#07518b" fontSize="23" fontWeight="800">{Math.round(percent)}%</text>
        <text x="100" y="115" textAnchor="middle" fill="#47728c" fontSize="10" fontWeight="700">TO REWARD</text>
      </svg>
    </div>
    <div className="reward-wheel-copy">
      <p className="eyebrow dark">SURFQUEST REWARDS</p>
      <h3 id="crossing-wheel-title">Your reward wheel</h3>
      <p>Every complete 10 minutes in your Surf Log earns 1 point. Reach 10,000 lifetime points and a reward coupon is generated automatically.</p>
      {!account ? <p>Sign in and record surf sessions to start collecting Surf Points.</p> : <>
        <div className="reward-wheel-balances">
          <div><strong>{(wallet?.tokens ?? 0).toLocaleString()}</strong><span>Available points</span></div>
          <div><strong>{lifetimePoints.toLocaleString()}</strong><span>Lifetime points</span></div>
        </div>
        <div className="reward-wheel-progress">
          <div><strong>Next coupon</strong><span>{remaining.toLocaleString()} points remaining</span></div>
          <progress value={progress} max={COUPON_MILESTONE_POINTS}/>
        </div>
        <p className="muted">This is a guaranteed milestone reward: no points are wagered, randomly lost, or deducted.</p>
        {coupons.length > 0 && <div className="reward-wheel-coupons">
          <h4>Unlocked SurfQuest coupons</h4>
          {coupons.map(coupon => {
            const expired = Date.now() >= Date.parse(coupon.expiresAt);
            return <article key={coupon.code}>
              <strong>{coupon.discountPercent}% reward</strong>
              <code>{coupon.code}</code>
              <span>{expired ? 'Expired' : 'Pending Decathlon activation'}</span>
              <small>Expires {new Date(coupon.expiresAt).toLocaleDateString()}</small>
            </article>;
          })}
        </div>}
      </>}
    </div>
  </section>;
}

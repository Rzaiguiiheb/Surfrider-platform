import { useEffect, useState, useSyncExternalStore } from 'react';
function subscribe(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => { window.removeEventListener('online', callback); window.removeEventListener('offline', callback); };
}
const getOnline = () => navigator.onLine;
const features = [
  ['01', 'Ocean conditions', 'Explore surf conditions and coastal information.'],
  ['02', 'Report pollution', 'Record observations and help protect the coast.'],
  ['03', 'Offline journey', 'Prepare for travel with limited connectivity.'],
  ['04', 'Equipment guide', 'Find equipment suited to your activity.'],
] as const;
export default function App() {
  const online = useSyncExternalStore(subscribe, getOnline, () => true);
  const [api, setApi] = useState('Not checked');
  useEffect(() => { if (!online) { setApi('Offline'); return; } let active = true; const controller = new AbortController(); setApi('Checking'); const timer = window.setTimeout(() => controller.abort(), 4000); fetch('/health/ready', {signal: controller.signal, cache: 'no-store'}).then(async r => { const data = await r.json(); if (active) setApi(r.ok && data.status === 'ready' ? 'Ready' : 'Unavailable'); }).catch(() => { if (active) setApi('Unavailable'); }).finally(() => { window.clearTimeout(timer); }); return () => { active = false; window.clearTimeout(timer); controller.abort(); }; }, [online]);
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="header"><div className="brand"><span aria-hidden="true">≈</span> Ocean Pulse</div><span className="connection" role="status">{online ? 'Network available' : 'Offline'} · API: {api}</span></header>
    <main id="main" tabIndex={-1}>
      <section className="hero"><p className="eyebrow">COASTAL COMPANION</p><h1>Explore the coast.<br/>Protect what matters.</h1><p>One place for ocean awareness, responsible exploration and resilient reporting.</p><span className="tag">Development preview</span></section>
      <section aria-labelledby="features"><h2 id="features">Your coastal toolkit</h2><div className="tiles">{features.map(([number,title,description]) => <article key={number}><span className="number">{number}</span><h3>{title}</h3><p>{description}</p><small>Coming soon</small></article>)}</div></section>
      <aside className="notice"><strong>Foundation preview</strong><p>Reporting, live conditions and offline persistence are not connected yet. Network availability does not guarantee server access.</p></aside>
    </main><footer>Ocean Pulse · Nuit de l’Info</footer>
  </>;
}

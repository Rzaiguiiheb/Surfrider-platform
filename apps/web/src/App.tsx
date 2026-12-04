import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { getProfile, subscribeToSession } from './features/auth/session';
import Account from './features/auth/Account';
import ReportForm from './features/reports/ReportForm';
import LocalReports from './features/reports/LocalReports';
const Conditions = lazy(() => import('./features/coastal/Conditions'));
const Equipment = lazy(() => import('./features/equipment/Equipment'));
function subscribe(callback: () => void) {
  window.addEventListener('online',callback); window.addEventListener('offline',callback);
  return () => { window.removeEventListener('online',callback); window.removeEventListener('offline',callback); };
}
const getOnline = () => navigator.onLine;
const links = [['conditions','Ocean conditions'],['report','Report pollution'],['queue','My reports'],['equipment','Equipment']] as const;
export default function App() {
  const online = useSyncExternalStore(subscribe,getOnline,()=>true);
  const [api,setApi] = useState('Not checked');
  const profile = useSyncExternalStore(subscribeToSession,getProfile,()=>null);
  const account = profile?.accountId ?? null;
  const [refresh,setRefresh] = useState(0);
  useEffect(() => {
    if (!online) { setApi('Offline'); return; }
    let active=true; const controller=new AbortController(); setApi('Checking');
    const timer=window.setTimeout(()=>controller.abort(),4000);
    fetch('/health/ready',{signal:controller.signal,cache:'no-store'}).then(async r=>{ const data=await r.json(); if(active) setApi(r.ok&&data.status==='ready'?'Ready':'Unavailable'); }).catch(()=>{if(active)setApi('Unavailable');}).finally(()=>window.clearTimeout(timer));
    return ()=>{active=false;window.clearTimeout(timer);controller.abort();};
  },[online,refresh]);
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="header"><a className="brand" href="#main"><span aria-hidden="true">≈</span> Ocean Pulse</a><span className="connection" role="status">{online?'Network available':'Offline'} · API: {api}</span><button className="header-button" disabled={!online} onClick={()=>setRefresh(v=>v+1)}>Check API</button></header>
    <nav className="navigation" aria-label="Main navigation">{links.map(([id,label])=><a key={id} href={'#'+id}>{label}</a>)}</nav>
    <main id="main" tabIndex={-1}>
      <section className="hero"><p className="eyebrow">COASTAL COMPANION</p><h1>Explore the coast.<br/>Protect what matters.</h1><p>Prepare your next adventure, explore marine conditions and document coastal pollution.</p><div className="hero-actions"><a className="primary-link" href="#report">Make an observation</a><a className="outline-link" href="#conditions">Explore conditions</a></div></section>
      <div className="feature-layout">
        <div id="conditions"><Suspense fallback={<p role="status">Loading ocean tools…</p>}><Conditions online={online}/></Suspense></div>
        <div id="report"><Account profile={profile} online={online}/><ReportForm key={account??'guest'} account={account}/></div>
        <div id="queue"><LocalReports key={account??'guest'} account={account}/></div>
        <div id="equipment"><Suspense fallback={<p role="status">Loading equipment tools…</p>}><Equipment/></Suspense></div>
      </div>
      <aside className="notice"><strong>Integration preview</strong><p>Local reports can be saved with a configured account. Network delivery, offline travel activities and official challenge verification are being integrated separately. Network availability does not guarantee server access.</p></aside>
    </main><footer>Ocean Pulse · Nuit de l’Info</footer>
  </>;
}

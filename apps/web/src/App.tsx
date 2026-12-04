import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getProfile, getSyncSession, subscribeToSession } from './features/auth/session';
import Account from './features/auth/Account';
import ReportForm from './features/reports/ReportForm';
import LocalReports from './features/reports/LocalReports';
import { startForegroundSync, type ForegroundSyncController } from './offline/foreground';
import { createConnectivityMonitor } from './offline/connectivity';
import { clearQuizAnswerCache } from './offline/travelPack';
const Travel = lazy(() => import('./features/travel/Travel'));
const Conditions = lazy(() => import('./features/coastal/Conditions'));
const Equipment = lazy(() => import('./features/equipment/Equipment'));
const SurfSessions = lazy(() => import('./features/sessions/SurfSessions'));
function subscribe(callback: () => void) {
  window.addEventListener('online',callback); window.addEventListener('offline',callback);
  return () => { window.removeEventListener('online',callback); window.removeEventListener('offline',callback); };
}
const getOnline = () => navigator.onLine;
const links = [['conditions','The lineup'],['equipment','Surf gear'],['sessions','Surf log'],['travel','The crossing'],['report','Protect a spot'],['account','Account']] as const;
type Page = typeof links[number][0];
function currentPage(): Page { const hash = location.hash.slice(1); if (hash === 'queue') return 'report'; return links.some(([id]) => id === hash) ? hash as Page : 'conditions'; }
export default function App() {
  const online = useSyncExternalStore(subscribe,getOnline,()=>true);
  const [api,setApi] = useState('Not checked');
  const profile = useSyncExternalStore(subscribeToSession,getProfile,()=>null);
  const account = profile?.accountId ?? null;
  const [refresh,setRefresh] = useState(0);
  const [reconnected,setReconnected] = useState(false);
  const [page,setPage] = useState<Page>(currentPage);
  useEffect(()=>{const change=()=>setPage(currentPage());window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  const sync=useRef<ForegroundSyncController|null>(null);
  useEffect(()=>{const controller=startForegroundSync({getSession:async()=>navigator.onLine?getSyncSession():null},subscribeToSession);sync.current=controller;return()=>{sync.current=null;controller.stop();};},[]);
  useEffect(()=>{const monitor=createConnectivityMonitor(()=>{setReconnected(true);void sync.current?.run().catch(()=>undefined);});return()=>monitor.dispose();},[]);
  function onSaved(){const controller=sync.current;if(controller)void controller.run().then(()=>{if(sync.current===controller)return controller.run();}).catch(()=>undefined);}
  async function clearPrivateCache(id:string){if(typeof caches!=='undefined')await clearQuizAnswerCache(id,caches);}
  useEffect(() => {
    if (!online) { setApi('Offline'); return; }
    let active=true; const controller=new AbortController(); setApi('Checking');
    const timer=window.setTimeout(()=>controller.abort(),4000);
    fetch('/health/ready',{signal:controller.signal,cache:'no-store'}).then(async r=>{ const data=await r.json(); if(active) setApi(r.ok&&data.status==='ready'?'Ready':'Unavailable'); }).catch(()=>{if(active)setApi('Unavailable');}).finally(()=>window.clearTimeout(timer));
    return ()=>{active=false;window.clearTimeout(timer);controller.abort();};
  },[online,refresh]);
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <header className="header"><a className="brand" href="#conditions" aria-label="Ocean Pulse home"><img src="/ocean-pulse.svg" alt="" width="44" height="44" style={{display:"block"}}/><span>OCEAN PULSE <small>THE SURF COMPANION</small></span></a><div className="header-actions"><span className="connection" role="status"><i/> {online?'Online':'Offline mode'}</span><a href="#account">{account?'My account':'Sign in'} ↗</a></div></header>
    <nav className="navigation" aria-label="Main navigation">{links.map(([id,label],index)=><a key={id} href={'#'+id} aria-current={page===id?'page':undefined}><span>0{index+1}</span> {label}</a>)}</nav>
    <main id="main" tabIndex={-1}>
      <section className="hero"><div className="hero-copy"><p className="eyebrow">✳ &nbsp; YOUR NEXT SESSION STARTS HERE</p><h1>Find your<br/><em>flow.</em></h1><p>Your place to check the ocean, prepare your gear and remember every ride.</p><div className="hero-actions"><a className="primary-link" href="#conditions">Explore the lineup ↗</a><a className="outline-link" href="#sessions">Log a session ↗</a></div></div><div className="hero-art" aria-hidden="true"><div className="sun"/><div className="wave wave-one"/><div className="wave wave-two"/><div className="wave wave-three"/><span>OCEAN PULSE<br/>STAY CLOSE TO THE WATER</span></div></section>
      <div className="section-heading"><div><p className="eyebrow dark">THE SURF JOURNAL / 0{links.findIndex(([id])=>id===page)+1}</p><h2>{links.find(([id])=>id===page)?.[1]}</h2></div><span>MADE FOR DAYS LIKE THESE ↗</span></div>
      <div className="feature-layout">
        <div id="conditions" hidden={page!=='conditions'}><Suspense fallback={<p role="status">Loading ocean tools…</p>}><Conditions online={online}/></Suspense></div>
        <div id="equipment" hidden={page!=='equipment'}><Suspense fallback={<p role="status">Loading equipment tools…</p>}><Equipment/></Suspense></div>
        <div id="account" hidden={page!=='account'}><Account profile={profile} online={online} onBeforeSignOut={clearPrivateCache}/><details><summary>Connection details</summary><p>Service: {api}</p><button className="secondary" disabled={!online} onClick={()=>setRefresh(v=>v+1)}>Check connection</button></details></div>
        <div id="sessions" hidden={page!=='sessions'}><Suspense fallback={<p role="status">Loading surf log…</p>}><SurfSessions key={account??'guest'} account={account}/></Suspense></div>
        <div id="report" hidden={page!=='report'}><ReportForm key={account??'guest'} account={account} onSaved={onSaved}/><LocalReports key={account??'guest'} account={account}/></div>
        {reconnected&&<aside className="notice" role="status">Connection restored. Pending reports can retry after authentication. <a href="#conditions">Review fresh forecasts</a> <button className="secondary" onClick={()=>setReconnected(false)}>Dismiss</button></aside>}
        <div id="travel" hidden={page!=='travel'}><Suspense fallback={<p role="status">Loading crossing tools…</p>}><Travel key={account??'guest'} account={account} online={online}/></Suspense></div>
      </div>
    </main><footer><strong>OCEAN PULSE</strong> &nbsp; · &nbsp; For the waves. For the places we love.</footer>
  </>;
}

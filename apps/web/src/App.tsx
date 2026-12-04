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
const links = [['conditions','Before your surf'],['equipment','Surf gear'],['sessions','My sessions'],['travel','Offline games'],['report','Protect your spot'],['account','Account']] as const;
export default function App() {
  const online = useSyncExternalStore(subscribe,getOnline,()=>true);
  const [api,setApi] = useState('Not checked');
  const profile = useSyncExternalStore(subscribeToSession,getProfile,()=>null);
  const account = profile?.accountId ?? null;
  const [refresh,setRefresh] = useState(0);
  const [reconnected,setReconnected] = useState(false);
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
    <header className="header"><a className="brand" href="#main"><span aria-hidden="true">≈</span> Ocean Pulse</a><span className="connection" role="status">{online?'Network available':'Offline'} · API: {api}</span><button className="header-button" disabled={!online} onClick={()=>setRefresh(v=>v+1)}>Check API</button></header>
    <nav className="navigation" aria-label="Main navigation">{links.map(([id,label])=><a key={id} href={'#'+id}>{label}</a>)}</nav>
    <main id="main" tabIndex={-1}>
      <section className="hero"><p className="eyebrow">YOUR SURF COMPANION</p><h1>Before the waves.<br/>After the ride.</h1><p>Check the conditions, find surf gear, log your sessions and play offline. Help protect the spots you surf.</p><div className="hero-actions"><a className="primary-link" href="#conditions">Check conditions</a><a className="outline-link" href="#sessions">Log a session</a></div></section>
      <div className="feature-layout">
        <div id="conditions"><Suspense fallback={<p role="status">Loading ocean tools…</p>}><Conditions online={online}/></Suspense></div>
        <div id="equipment"><Suspense fallback={<p role="status">Loading equipment tools…</p>}><Equipment/></Suspense></div>
        <div id="account"><Account profile={profile} online={online} onBeforeSignOut={clearPrivateCache}/></div>
        <div id="sessions"><Suspense fallback={<p role="status">Loading surf log…</p>}><SurfSessions key={account??'guest'} account={account}/></Suspense></div>
        <div id="report"><ReportForm key={account??'guest'} account={account} onSaved={onSaved}/></div>
        <div id="queue"><LocalReports key={account??'guest'} account={account}/></div>
        {reconnected&&<aside className="notice" role="status">Connection restored. Pending reports can retry after authentication. <a href="#conditions">Review fresh forecasts</a> <button className="secondary" onClick={()=>setReconnected(false)}>Dismiss</button></aside>}
        <div id="travel"><Suspense fallback={<p role="status">Loading crossing tools…</p>}><Travel key={account??'guest'} account={account} online={online}/></Suspense></div>
      </div>
    </main><footer>Ocean Pulse · Nuit de l’Info</footer>
  </>;
}

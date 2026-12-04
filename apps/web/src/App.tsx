import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getProfile, getSyncSession, subscribeToSession } from './features/auth/session';
import Account from './features/auth/Account';
import ReportForm from './features/reports/ReportForm';
import LocalReports from './features/reports/LocalReports';
import { startForegroundSync, type ForegroundSyncController } from './offline/foreground';
import { monitorReachability, type ReachabilityMonitor, type ReachabilityState } from './offline/reachability';
import { clearQuizAnswerCache } from './offline/travelPack';
const Travel = lazy(() => import('./features/travel/Travel'));
const Conditions = lazy(() => import('./features/coastal/Conditions'));
const Equipment = lazy(() => import('./features/equipment/Equipment'));
const SurfSessions = lazy(() => import('./features/sessions/SurfSessions'));
const links = [['conditions','The lineup'],['equipment','Surf gear'],['sessions','Surf log'],['travel','The crossing'],['report','Protect a spot'],['account','Account']] as const;
type Page = typeof links[number][0];
function currentPage(): Page { const hash = location.hash.slice(1); if (hash === 'queue') return 'report'; if (hash === 'travel-wheel') return 'travel'; return links.some(([id]) => id === hash) ? hash as Page : 'conditions'; }
function Surfboard() { return <svg className="surfboard" viewBox="0 0 120 420" aria-hidden="true"><path d="M60 4C102 80 112 300 60 416 8 300 18 80 60 4Z" fill="#fff"/><path d="M60 30V400" stroke="#FF8A5B" strokeWidth="4"/><path d="M26 220H94" stroke="#52E5FF" strokeWidth="14" opacity=".8"/><path d="M60 4C102 80 112 300 60 416" stroke="#DDF6FF" strokeWidth="3" fill="none"/></svg>; }
function PageIntro({page}: {page: Page}) {
 if(page==='conditions') return <section className="hero"><div className="hero-copy"><p className="eyebrow">YOUR SURF COMPANION · SINCE FIRST LIGHT</p><h1>Ride Beyond<br/>The <em>Horizon</em></h1><p>Find your next wave, prepare for the ocean and keep the good days close.</p><div className="hero-actions"><a className="primary-link" href="#conditions">Enter the ocean</a><a className="outline-link" href="#sessions">Log your surf</a></div></div><div className="hero-art" aria-hidden="true"/><svg className="sun-rays" viewBox="0 0 1200 720" preserveAspectRatio="none" aria-hidden="true"><defs><radialGradient id="sun-glow"><stop stopColor="#fff9dd" stopOpacity=".9"/><stop offset="1" stopColor="#fff9dd" stopOpacity="0"/></radialGradient><linearGradient id="ray-light" x1="0" y1="0" x2=".8" y2="1"><stop stopColor="#fff9e5" stopOpacity=".65"/><stop offset="1" stopColor="#fff9e5" stopOpacity="0"/></linearGradient></defs><circle cx="140" cy="40" r="220" fill="url(#sun-glow)"/><g fill="url(#ray-light)"><path d="M140 40 L0 720 L160 720Z"/><path d="M140 40 L200 720 L300 720Z"/><path d="M140 40 L360 720 L425 720Z"/><path d="M140 40 L500 720 L550 720Z"/><path d="M140 40 L660 720 L700 720Z"/><path d="M140 40 L830 720 L880 720Z"/><path d="M140 40 L1030 720 L1090 720Z"/></g></svg><span className="hero-caption">SURF MORE. WORRY LESS. ✦</span></section>;
 if(page==='equipment') return <section className="page-intro gear-intro"><div className="intro-copy"><p className="eyebrow dark">DECATHLON · THE GEAR ROOM</p><h1>Find your<br/><em>perfect fit.</em></h1><p>From your first foam board to the little things that make a big difference.</p><a href="#equipment" className="primary-link">Explore surf gear</a></div><div className="intro-image gear-image" role="img" aria-label="Surfboard and equipment by the ocean"/><span className="floating-stamp" aria-hidden="true">READY FOR<br/>THE WATER ✦</span></section>;
 if(page==='sessions') return <section className="page-intro log-intro"><div className="intro-image log-image" role="img" aria-label="Surfer walking to the ocean"/><div className="intro-copy"><p className="eyebrow dark">YOUR SURF JOURNAL</p><h1>Every wave<br/><em>has a story.</em></h1><p>Keep the sessions, the saltwater and the moments you want to remember.</p><a className="primary-link" href="#sessions">Write your next chapter</a></div><span className="floating-stamp" aria-hidden="true">GOOD DAYS<br/>IN THE WATER ✦</span></section>;
 if(page==='travel') return <section className="page-intro crossing-intro">
  <div className="intro-copy">
   <p className="eyebrow">GETLINK · OFFLINE CROSSING</p>
   <h1>The Crossing<br/><em>Game Room.</em></h1>
   <p>Take a seat at the wheel or try high–low dice. The room stays open even when the signal drops.</p>
   <div className="crossing-intro-actions"><a className="primary-link" href="#travel-wheel">Play the wheel <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg></a><span className="crossing-play-label">Play points only</span></div>
  </div>
  <figure className="crossing-photo-frame">
   <img src="/crossing-roulette.webp" width={921} height={639} alt="Close-up of a real roulette wheel, showing its metal spindle, numbered pockets and ivory-colored ball"/>
   <figcaption>Photo: <a href="https://commons.wikimedia.org/wiki/File:Roulette_wheel.jpg" target="_blank" rel="noreferrer">Toni Lozano</a> · <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noreferrer">CC BY 2.0</a></figcaption>
  </figure>
 </section>;
 if(page==='report') return <section className="page-intro protect-intro"><div className="intro-copy"><p className="eyebrow dark">SURFRIDER · OCEAN CARE</p><h1>Love the ocean.<br/><em>Leave it better.</em></h1><p>Protect the places you surf. Share what you see and help keep the coastline beautiful.</p><a className="primary-link" href="#report">Make an observation</a></div><figure className="protect-scene"><div className="protect-photo" role="img" aria-label="A surfer walking along a sunlit shoreline"/><figcaption>FOR THE WAVES AND WHAT LIVES BENEATH <span aria-hidden="true">✦</span></figcaption></figure></section>;
 return <section className="page-intro account-intro"><div className="intro-copy"><p className="eyebrow dark">YOUR SPACE</p><h1>Welcome<br/><em>back to shore.</em></h1><p>Sign in to save reports, keep your surf log and prepare your crossing.</p><a className="primary-link" href="#account">Your account</a></div><Surfboard/></section>;
}
export default function App() {
  const [connectionStatus, setConnectionStatus] = useState<ReachabilityState>(() => navigator.onLine ? 'checking' : 'offline');
  const online = connectionStatus === 'online';
  const reachability = useRef<ReachabilityMonitor | null>(null);
  const [api,setApi] = useState('Not checked');
  const profile = useSyncExternalStore(subscribeToSession,getProfile,()=>null);
  const account = profile?.accountId ?? null;
  const [refresh,setRefresh] = useState(0);
  const [reconnected,setReconnected] = useState(false);
  const [page,setPage] = useState<Page>(currentPage);
  useEffect(()=>{const change=()=>setPage(currentPage());window.addEventListener('hashchange',change);return()=>window.removeEventListener('hashchange',change);},[]);
  useEffect(()=>{
    const ripple = (event: PointerEvent) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !(event.target instanceof Element)) return;
      const control = event.target.closest('button:not(:disabled), a.primary-link, a.outline-link, .navigation a, .header-actions a');
      if (!control) return;
      const dot = document.createElement('span'); dot.className = 'click-ripple'; dot.setAttribute('aria-hidden','true');
      dot.style.left = `${event.clientX}px`; dot.style.top = `${event.clientY}px`;
      document.body.appendChild(dot); dot.addEventListener('animationend',()=>dot.remove(),{once:true});
      window.setTimeout(()=>dot.remove(),1000);
    };
    document.addEventListener('pointerdown',ripple); return ()=>document.removeEventListener('pointerdown',ripple);
  },[]);
  function navigate(event: React.MouseEvent<HTMLAnchorElement>, destination: Page) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== '#' + destination) history.pushState(null, '', '#' + destination);
    setPage(destination);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  const sync=useRef<ForegroundSyncController|null>(null);
  useEffect(() => {
    const controller = startForegroundSync({
      getSession: async () => reachability.current?.getState() === 'online' ? getSyncSession() : null,
    }, subscribeToSession);
    sync.current = controller;

    const monitor = monitorReachability((next, previous) => {
      setConnectionStatus(next);
      if (next === 'offline') setReconnected(false);
      if (next === 'online') {
        if (previous === 'offline') setReconnected(true);
        // Retry after any in-flight task that saw the connection as offline.
        void controller.run().then(() => {
          if (sync.current === controller && reachability.current?.getState() === 'online') return controller.run();
        }).catch(() => undefined);
      }
    });
    reachability.current = monitor;
    setConnectionStatus(monitor.getState());
    return () => { monitor.dispose(); reachability.current = null; sync.current = null; controller.stop(); };
  }, []);
  function onSaved(){const controller=sync.current;if(controller)void controller.run().then(()=>{if(sync.current===controller)return controller.run();}).catch(()=>undefined);}
  async function clearPrivateCache(id:string){if(typeof caches!=='undefined')await clearQuizAnswerCache(id,caches);}
  useEffect(() => {
    if (!online) { setApi(connectionStatus === 'checking' ? 'Checking' : 'Offline'); return; }
    let active=true; const controller=new AbortController(); setApi('Checking');
    const timer=window.setTimeout(()=>controller.abort(),4000);
    fetch('/health/ready',{signal:controller.signal,cache:'no-store'}).then(async r=>{ const data=await r.json(); if(active) setApi(r.ok&&data.status==='ready'?'Ready':'Unavailable'); }).catch(()=>{if(active)setApi('Unavailable');}).finally(()=>window.clearTimeout(timer));
    return ()=>{active=false;window.clearTimeout(timer);controller.abort();};
  },[connectionStatus,online,refresh]);
  const inGameRoom = page === 'travel';
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <div className={inGameRoom ? 'ocean-atmosphere room-atmosphere' : 'ocean-atmosphere'} aria-hidden="true"><div className="ambient-sun"/><div className="ambient-wave ambient-wave-one"/><div className="ambient-wave ambient-wave-two"/><div className="ambient-wave ambient-wave-three"/><div className="ambient-glints"/></div>
    <header className={inGameRoom ? 'header room-header' : 'header'}><a className="brand" href="#conditions" onClick={event=>navigate(event,'conditions')}><img className="brand-wordmark" src="/surfquest-full-logo.svg" alt="SurfQuest" width="190" height="58"/></a><nav className="navigation" aria-label="Main navigation">{links.map(([id,label])=><a key={id} href={'#'+id} onClick={event=>navigate(event,id)} aria-current={page===id?'page':undefined}>{label}</a>)}</nav><div className="header-actions"><span className="connection" role="status" title="Connection to SurfQuest">{online ? 'Online' : connectionStatus === 'checking' ? 'Checking…' : 'Offline'}</span><a href="#account" onClick={event=>navigate(event,'account')}>{account?'Account':'Sign in'}</a></div></header>
    <main id="main" tabIndex={-1} className={inGameRoom ? 'crossing-room' : undefined}>
      <PageIntro key={page} page={page}/>
      <div className="section-heading"><div><p className="eyebrow dark">{inGameRoom ? 'SURFQUEST AFTER DARK' : 'YOUR SURF JOURNEY'}</p><h2>{page==='conditions'?<>Where the <em>current</em> takes you</>:inGameRoom?'At the table':links.find(([id])=>id===page)?.[1]}</h2></div><span>{inGameRoom ? 'OFFLINE PLAY · NO CASH VALUE' : 'MADE FOR DAYS BY THE WATER'}</span></div>
      <div className={'feature-layout feature-' + page}>
        <div id="conditions" hidden={page!=='conditions'}><Suspense fallback={<p role="status">Loading ocean tools…</p>}><Conditions online={online}/></Suspense></div>
        <div id="equipment" hidden={page!=='equipment'}><Suspense fallback={<p role="status">Loading equipment tools…</p>}><Equipment/></Suspense></div>
        <div id="account" hidden={page!=='account'}><Account profile={profile} online={online} onBeforeSignOut={clearPrivateCache}/><details><summary>Connection details</summary><p>Service: {api}</p><button className="secondary" onClick={() => { reachability.current?.refresh(); setRefresh(v => v+1); }}>Check connection</button></details></div>
        <div id="sessions" hidden={page!=='sessions'}><Suspense fallback={<p role="status">Loading surf log…</p>}><SurfSessions key={account??'guest'} account={account}/></Suspense></div>
        <div id="report" hidden={page!=='report'}><ReportForm key={account??'guest'} account={account} onSaved={onSaved}/><LocalReports key={account??'guest'} account={account}/></div>
        {reconnected&&<aside className="notice" role="status">Connection restored. Pending reports can retry after authentication. <a href="#conditions">Review fresh forecasts</a> <button className="secondary" onClick={()=>setReconnected(false)}>Dismiss</button></aside>}
        <div id="travel" hidden={page!=='travel'}><Suspense fallback={<p role="status">Loading crossing tools…</p>}><Travel key={account??'guest'} account={account} online={online}/></Suspense></div>
      </div>
    </main><footer className={inGameRoom ? 'room-footer' : undefined}><strong>SurfQuest</strong> &nbsp; · &nbsp; Ride beyond the horizon.</footer>
  </>;
}

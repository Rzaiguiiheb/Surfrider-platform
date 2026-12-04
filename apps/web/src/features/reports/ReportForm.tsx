import { useEffect, useRef, useState, type FormEvent } from 'react';
import { saveReportOffline } from '../../offline/database';
import { categories, draftPayload, localDateTime, type ReportDraft } from './draft';
const initial = (): ReportDraft => ({ category:'plastic', description:'', locationMode:'manual', manual:'', latitude:'', longitude:'', observedAt:localDateTime() });
export default function ReportForm({ account, onSaved }: { account: string | null; onSaved?: () => void }) {
  const [draft,setDraft] = useState(initial);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [locating,setLocating] = useState(false);
  const saveLock = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; },[]);
  function set<K extends keyof ReportDraft>(key: K, value: ReportDraft[K]) { setDraft(previous => ({...previous,[key]:value})); }
  function locate() {
    if (!navigator.geolocation) { setMessage('Location services are unavailable. Enter your location manually.'); return; }
    setLocating(true); setMessage('Requesting your location…');
    navigator.geolocation.getCurrentPosition(position => {
      if (!active.current) return;
      setDraft(d => ({...d, locationMode:'coordinates',latitude:String(position.coords.latitude),longitude:String(position.coords.longitude)})); setLocating(false); setMessage('Location obtained. Review it before saving.');
    },() => { if (active.current) { setLocating(false); setMessage('Location not available. Use the manual location option.'); } },{timeout:10000,maximumAge:0,enableHighAccuracy:false});
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saveLock.current) return;
    setMessage('');
    try {
      if (!account) throw new Error('Sign in to save this report to your account’s local queue.');
      if (!crypto.randomUUID) throw new Error('Use HTTPS or localhost to create a secure report identifier.');
      const id = crypto.randomUUID(); const payload = draftPayload(draft,id);
      saveLock.current = true; setBusy(true);
      await saveReportOffline(account,id,payload);
      onSaved?.();
      if (active.current) { setDraft(initial()); setMessage('Saved on this device. Pending delivery — not yet received by the server.'); }
    } catch (error) { if (active.current) setMessage(error instanceof Error ? error.message : 'Could not save the report. Your draft is retained.'); }
    finally { saveLock.current = false; if (active.current) setBusy(false); }
  }
  return <section className="panel" aria-labelledby="report-title"><p className="eyebrow dark">COASTAL OBSERVATIONS</p><h2 id="report-title">Report pollution</h2><p>Document what you observe. Do not approach hazardous waste or enter unsafe water.</p>
    {!account && <p className="notice">Sign in to queue a report. Unsaved form entries are not stored.</p>}
    <form onSubmit={submit} className="report-form"><div className="field-row"><label>Category<select value={draft.category} onChange={e => set('category',e.target.value as ReportDraft['category'])}>{categories.map(category => <option key={category}>{category}</option>)}</select></label><label>Observed at (local time)<input type="datetime-local" value={draft.observedAt} onChange={e => set('observedAt',e.target.value)} required/></label></div>
      <label>Description<textarea rows={4} maxLength={2000} required value={draft.description} onChange={e => set('description',e.target.value)} placeholder="What did you observe?"/></label>
      <fieldset><legend>Location</legend><div className="field-row"><label className="check-line"><input type="radio" name="location" checked={draft.locationMode==='manual'} onChange={() => set('locationMode','manual')}/>Manual location</label><label className="check-line"><input type="radio" name="location" checked={draft.locationMode==='coordinates'} onChange={() => set('locationMode','coordinates')}/>Coordinates</label><button type="button" className="secondary" disabled={locating || busy} onClick={locate}>{locating ? 'Locating…' : 'Use my location'}</button></div>
      {draft.locationMode==='manual' ? <label>Location description<input value={draft.manual} onChange={e => set('manual',e.target.value)} minLength={3} maxLength={200} required/></label> : <div className="field-row"><label>Latitude<input type="number" min={-90} max={90} step="any" value={draft.latitude} onChange={e => set('latitude',e.target.value)} required/></label><label>Longitude<input type="number" min={-180} max={180} step="any" value={draft.longitude} onChange={e => set('longitude',e.target.value)} required/></label></div>}</fieldset>
      <button disabled={!account || busy || locating}>{busy ? 'Saving…' : 'Save to local queue'}</button><p role="status">{message}</p>
    </form></section>;
}

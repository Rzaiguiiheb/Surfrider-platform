import { useEffect, useState } from 'react';
import { coastalPoints, fetchConditions, type MarineConditions } from './conditionsData';
export default function Conditions({ online }: { online: boolean }) {
  const [index, setIndex] = useState(0);
  const [data, setData] = useState<MarineConditions | null>(null);
  const [message, setMessage] = useState('Choose a coastal point to load its forecast.');
  const [loading, setLoading] = useState(false);
  const [request, setRequest] = useState(0);
  const point = coastalPoints[index] ?? coastalPoints[0]!;
  useEffect(() => {
    if (!online) { setLoading(false); setMessage('Offline — no new forecast available.'); return; }
    let active = true; const controller = new AbortController();
    setLoading(true); setData(null); setMessage('Loading forecast…');
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    fetchConditions(point, controller.signal).then(value => { if (active) { setData(value); setMessage('Marine model forecast, not a beach safety assessment.'); } }).catch(() => { if (active) setMessage('Forecast unavailable. Try again when connected.'); }).finally(() => { window.clearTimeout(timeout); if (active) setLoading(false); });
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [point, online, request]);
  const metrics = data ? [['Wave height', data.waveHeight, 'm'], ['Wave period', data.wavePeriod, 's'], ['Swell height', data.swellHeight, 'm'], ['Sea temperature', data.seaTemperature, '°C']] as const : [];
  return <section className="panel" aria-labelledby="conditions-title"><p className="eyebrow dark">SURFRIDER · COASTAL EXPLORATION</p><h2 id="conditions-title">Ocean conditions</h2><p>Explore marine model forecasts for selected coastal areas.</p>
    <div className="field-row"><label>Coastal point<select value={index} onChange={e => { setIndex(Number(e.target.value)); setData(null); }}>{coastalPoints.map((p,i) => <option value={i} key={p.name}>{p.name}</option>)}</select></label><button disabled={!online || loading} onClick={() => setRequest(v => v+1)}>Refresh forecast</button></div>
    <p role="status">{message}</p>{data && <><div className="metric-grid">{metrics.map(([label,value,unit]) => <article key={label}><span>{label}</span><strong>{value === null ? 'Unavailable' : value.toFixed(1) + ' ' + unit}</strong></article>)}</div><p className="muted">Forecast time: {new Date(data.time).toLocaleString()} · {online ? 'Retrieved this visit' : 'Last retrieved in this session'}</p></>}
    <p className="muted">Source: <a href="https://open-meteo.com/en/docs/marine-weather-api" target="_blank" rel="noreferrer">Open-Meteo Marine API</a>. Check local flags, lifeguards and official warnings before entering the water.</p></section>;
}

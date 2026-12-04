import { useEffect, useState } from 'react';
import { coastalPoints, fetchConditions, type CoastalConditions, type CoastalPoint } from './conditionsData';

const pointsByCountry = new Map<string, CoastalPoint[]>();
for (const point of coastalPoints) {
  const group = pointsByCountry.get(point.country);
  if (group) group.push(point);
  else pointsByCountry.set(point.country, [point]);
}

export default function Conditions({ online }: { online: boolean }) {
  const [spotId, setSpotId] = useState('la-marsa');
  const [snapshot, setSnapshot] = useState<{ spotId: string; forecast: CoastalConditions } | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [request, setRequest] = useState(0);
  const point = coastalPoints.find(candidate => candidate.id === spotId) ?? coastalPoints[0]!;
  const data = snapshot?.spotId === point.id ? snapshot.forecast : null;

  useEffect(() => {
    if (!online) return;
    let active = true;
    const controller = new AbortController();
    setState('loading');
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    fetchConditions(point, controller.signal).then(forecast => {
      if (active) { setSnapshot({ spotId: point.id, forecast }); setState('ready'); }
    }).catch(() => {
      if (active) setState('error');
    }).finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [point, online, request]);

  const message = !online ? 'Offline. No new forecast available.'
    : state === 'loading' ? 'Loading forecast…'
    : state === 'error' ? (data ? 'Could not refresh. Showing the last forecast for this spot.' : 'Forecast unavailable. Try refreshing.')
    : state === 'ready' && data ? (!data.marine ? 'Marine forecast unavailable. Coastal weather is shown below.'
      : !data.weather ? 'Coastal weather unavailable. Marine forecast is shown below.' : 'Open-Meteo model forecast, not a beach safety assessment.')
    : 'Choose a coastal point to load its forecast.';
  const marine = data?.marine;
  const weather = data?.weather;
  const metrics = [
    ...(marine ? [['Wave height', marine.waveHeight, 'm'], ['Wave period', marine.wavePeriod, 's'], ['Swell height', marine.swellHeight, 'm'], ['Sea temperature', marine.seaTemperature, '°C']] as const : []),
    ...(weather ? [['Air temperature', weather.airTemperature, '°C'], ['Wind speed', weather.windSpeed, 'km/h'], ['Wind gusts', weather.windGusts, 'km/h'], ['Wind direction (from)', weather.windDirection, '°']] as const : []),
  ];

  const formatHourValue = (value: number | null, unit: string) => value === null ? 'Unavailable' : `${value} ${unit}`;

  return <section className="panel" aria-labelledby="conditions-title"><p className="eyebrow dark">SURFRIDER · COASTAL EXPLORATION</p><h2 id="conditions-title">Ocean conditions</h2><p>Explore weather and marine model forecasts for selected coastal areas.</p>
    <div className="field-row"><label>Coastal point<select value={point.id} onChange={e => { setSpotId(e.target.value); setState('idle'); }}>
      {Array.from(pointsByCountry, ([country, points]) => <optgroup key={country} label={country}>
        {points.map(spot => <option key={spot.id} value={spot.id}>{spot.label}</option>)}
      </optgroup>)}
    </select></label><button disabled={!online || state === 'loading'} onClick={() => setRequest(v => v+1)}>Refresh forecast</button></div>
    <p role="status">{message}</p>
    {data && <>
      <div className="metric-grid">{metrics.map(([label,value,unit]) => <article key={label}><span>{label}</span><strong>{value === null ? 'Unavailable' : value.toFixed(unit === '°' ? 0 : 1) + ' ' + unit}</strong></article>)}</div>
      {data.hourly.length > 0 && <details>
        <summary>Hourly coastal weather</summary>
        <ul>{data.hourly.map(hour => <li key={hour.time}>
          <time dateTime={hour.time}>{new Date(hour.time).toLocaleString()}</time>: {formatHourValue(hour.temperature, '°C')} · Humidity {formatHourValue(hour.humidity, '%')} · Wind {formatHourValue(hour.windSpeed, 'km/h')}
        </li>)}</ul>
      </details>}
      <p className="muted">
        {marine && <>Marine model time: {new Date(marine.time).toLocaleString()} · </>}
        {weather && <>Weather model time: {new Date(weather.time).toLocaleString()} · </>}
        {!online || state !== 'ready' ? 'Last retrieved: ' : 'Retrieved: '}{new Date(data.retrievedAt).toLocaleString()}
      </p>
    </>}
    <p className="muted">Source: <a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo Weather</a> and <a href="https://open-meteo.com/en/docs/marine-weather-api" target="_blank" rel="noreferrer">Open-Meteo Marine</a>. Check local flags, lifeguards and official warnings before entering the water.</p></section>;
}

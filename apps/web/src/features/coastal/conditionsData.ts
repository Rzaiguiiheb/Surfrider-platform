export interface CoastalPoint { id: string; name: string }
export const coastalPoints: readonly CoastalPoint[] = [
  { id: 'la-marsa', name: 'La Marsa, Tunisia' },
  { id: 'hammamet', name: 'Hammamet, Tunisia' },
  { id: 'biarritz', name: 'Biarritz, France' },
];
export interface MarineConditions { time: string; waveHeight: number | null; wavePeriod: number | null; swellHeight: number | null; seaTemperature: number | null }
interface CoastalWeather { time: string; airTemperature: number | null; windSpeed: number | null; windGusts: number | null; windDirection: number | null }
interface HourlyWeather { time: string; temperature: number | null; humidity: number | null; windSpeed: number | null }
export interface CoastalConditions { hourly: HourlyWeather[]; marine: MarineConditions | null; weather: CoastalWeather | null; retrievedAt: string }
function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Unexpected forecast response');
  return value as Record<string, unknown>;
}
function metric(value: unknown): number | null { return typeof value === 'number' && Number.isFinite(value) ? value : null; }
function modelTime(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z)?$/.test(value)) throw new Error('Forecast timestamp missing');
  const utc = value.endsWith('Z') ? value : value + 'Z';
  if (!Number.isFinite(Date.parse(utc))) throw new Error('Invalid forecast timestamp');
  return utc;
}
export function parseConditions(input: unknown): MarineConditions {
  const current = record(record(input).current);
  const result = { time: modelTime(current.time), waveHeight: metric(current.wave_height), wavePeriod: metric(current.wave_period), swellHeight: metric(current.swell_wave_height), seaTemperature: metric(current.sea_surface_temperature) };
  if ([result.waveHeight, result.wavePeriod, result.swellHeight, result.seaTemperature].every(v => v === null)) throw new Error('No marine model data for this point');
  return result;
}
function optional<T>(parse: () => T): T | null {
  try { return parse(); } catch { return null; }
}
export function parseForecast(input: unknown): CoastalConditions {
  const payload = record(input);
  const marine = optional(() => parseConditions(payload));
  const weather = optional(() => {
    const current = record(payload.weather);
    const values = { airTemperature: metric(current.temperature_2m), windSpeed: metric(current.wind_speed_10m), windGusts: metric(current.wind_gusts_10m), windDirection: metric(current.wind_direction_10m) };
    if (Object.values(values).every(value => value === null)) throw new Error('No coastal weather data for this point');
    return { time: modelTime(current.time), ...values };
  });
  if (!marine && !weather) throw new Error('No Open-Meteo forecast for this point');
  if (typeof payload.retrievedAt !== 'string' || !Number.isFinite(Date.parse(payload.retrievedAt))) throw new Error('Forecast retrieval time missing');
  const hourly = Array.isArray(payload.hourly) ? payload.hourly.flatMap((value: unknown) => {
    const hour = optional(() => {
      const row = record(value);
      const values = { temperature: metric(row.temperature_2m), humidity: metric(row.relative_humidity_2m), windSpeed: metric(row.wind_speed_10m) };
      return Object.values(values).some(v => v !== null) ? { time: modelTime(row.time), ...values } : null;
    });
    return hour ? [hour] : [];
  }).slice(0, 6) : [];
  return { marine, weather, hourly, retrievedAt: payload.retrievedAt };
}
export async function fetchConditions(point: CoastalPoint, signal: AbortSignal): Promise<CoastalConditions> {
  const response = await fetch(`/api/surf/spots/${encodeURIComponent(point.id)}/forecast`, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Open-Meteo forecast unavailable');
  return parseForecast(await response.json());
}

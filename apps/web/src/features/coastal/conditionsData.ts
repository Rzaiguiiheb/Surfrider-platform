export interface CoastalPoint { name: string; latitude: number; longitude: number }
export const coastalPoints: readonly CoastalPoint[] = [
  { name: 'La Marsa, Tunisia', latitude: 36.887, longitude: 10.349 },
  { name: 'Hammamet, Tunisia', latitude: 36.392, longitude: 10.624 },
  { name: 'Biarritz, France', latitude: 43.484, longitude: -1.578 },
];
export interface MarineConditions { time: string; waveHeight: number | null; wavePeriod: number | null; swellHeight: number | null; seaTemperature: number | null }
function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Unexpected forecast response');
  return value as Record<string, unknown>;
}
function metric(value: unknown): number | null { return typeof value === 'number' && Number.isFinite(value) ? value : null; }
export function parseConditions(input: unknown): MarineConditions {
  const current = record(record(input).current);
  if (typeof current.time !== 'string' || !Number.isFinite(Date.parse(current.time + 'Z'))) throw new Error('Forecast timestamp missing');
  const result = { time: current.time + 'Z', waveHeight: metric(current.wave_height), wavePeriod: metric(current.wave_period), swellHeight: metric(current.swell_wave_height), seaTemperature: metric(current.sea_surface_temperature) };
  if ([result.waveHeight, result.wavePeriod, result.swellHeight, result.seaTemperature].every(v => v === null)) throw new Error('No marine model data for this point');
  return result;
}
export async function fetchConditions(point: CoastalPoint, signal: AbortSignal): Promise<MarineConditions> {
  const params = new URLSearchParams({ latitude: String(point.latitude), longitude: String(point.longitude), current: 'wave_height,wave_period,swell_wave_height,sea_surface_temperature', timezone: 'GMT' });
  const response = await fetch('https://marine-api.open-meteo.com/v1/marine?' + params, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Marine forecast unavailable');
  return parseConditions(await response.json());
}

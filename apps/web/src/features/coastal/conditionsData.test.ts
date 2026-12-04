import { afterEach, describe, expect, it, vi } from 'vitest';
import { coastalPoints, fetchConditions, parseForecast } from './conditionsData';

const stamp = '2026-12-04T06:00';
const retrievedAt = '2026-12-04T06:04:05Z';
const both = {
  current: { time: stamp, wave_height: 0, swell_wave_height: 0.4 },
  weather: { time: stamp + 'Z', temperature_2m: 19, wind_speed_10m: 0, wind_direction_10m: 0 },
  hourly: [{ time: '2026-12-04T07:00', temperature_2m: 20, relative_humidity_2m: 65, wind_speed_10m: 0 }],
  retrievedAt,
};
afterEach(() => vi.unstubAllGlobals());

describe('Open-Meteo Conditions API', () => {
  it('requests the selected spot from the same-origin surf API', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(both));
    vi.stubGlobal('fetch', fetcher);
    const signal = new AbortController().signal;
    const data = await fetchConditions(coastalPoints[1]!, signal);
    expect(fetcher).toHaveBeenCalledWith('/api/surf/spots/hammamet/forecast', { signal, cache: 'no-store' });
    expect(data.marine).toMatchObject({ time: stamp + 'Z', waveHeight: 0 });
    expect(data.hourly).toEqual([{ time: '2026-12-04T07:00Z', temperature: 20, humidity: 65, windSpeed: 0 }]);
    expect(data.weather).toMatchObject({ time: stamp + 'Z', airTemperature: 19, windSpeed: 0, windDirection: 0, windGusts: null });
  });

  it('shows either model independently and rejects a response with neither', () => {
    expect(parseForecast({ ...both, current: null }).marine).toBeNull();
    expect(parseForecast({ ...both, weather: { time: 'invalid', temperature_2m: 19 } }).weather).toBeNull();
    expect(() => parseForecast({ current: null, weather: null, retrievedAt })).toThrow();
  });
});

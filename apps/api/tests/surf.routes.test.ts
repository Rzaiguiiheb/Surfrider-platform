import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { Prisma, type PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { createSurfRouter } from '../src/routes/surf.js';

function app(fetchForecast: typeof fetch = vi.fn(async () => new Response('unavailable', { status: 503 })) as typeof fetch) {
  const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'server-id', ...data, createdAt: new Date() }));
  const findMany = vi.fn(async () => []);
  const database = { surfSession: { create, findMany } } as unknown as PrismaClient;
  const api = express(); api.use(express.json());
  api.use('/api/surf', createSurfRouter({ database, verifyToken: async token => { if (token !== 'valid') throw new Error(); return { subject: 'account-a' }; }, fetchForecast }));
  return { api, create, findMany };
}
describe('surf API', () => {
  it('filters spots and labels product prices as examples', async () => {
    const { api } = app();
    const spots = await request(api).get('/api/surf/spots?q=biarritz');
    expect(spots.body.spots).toHaveLength(1); expect(spots.body.spots[0].id).toBe('biarritz');
    const products = await request(api).get('/api/surf/products?category=wetsuit');
    expect(products.body.pricesAreLive).toBe(false);
    expect(products.body.products.map((product: { id: string }) => product.id)).toEqual(['8504033', '8403218', '8646336']);
  });
  it('exposes all coastal points and finds named Tunisian beaches without accents', async () => {
    const { api } = app();
    const catalogue = await request(api).get('/api/surf/spots');
    expect(catalogue.status).toBe(200);
    expect(catalogue.body.spots.length).toBeGreaterThanOrEqual(45);
    const ids = catalogue.body.spots.map((spot: { id: string }) => spot.id);
    expect(new Set(ids).size).toBe(ids.length);
    const tunisia = await request(api).get('/api/surf/spots').query({ q: 'Tunisia' });
    expect(tunisia.body.spots.length).toBeGreaterThanOrEqual(20);
    const beach = await request(api).get('/api/surf/spots').query({ q: 'sidi bou said' });
    expect(beach.body.spots).toMatchObject([{ id: 'sidi-bou-said-beach', country: 'Tunisia', latitude: 36.86605, longitude: 10.34813 }]);
  });
  it('uses the selected Tunisian beach coordinates in both forecasts', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ current: { time: '2026-12-04T06:00', wave_height: 1, temperature_2m: 18 } }));
    const response = await request(app(fetcher).api).get('/api/surf/spots/cap-serrat-beach/forecast');
    expect(response.status).toBe(200);
    expect(response.body.spot.id).toBe('cap-serrat-beach');
    expect(fetcher).toHaveBeenCalledTimes(2);
    for (const [input] of fetcher.mock.calls) {
      const url = new URL(String(input));
      expect(url.searchParams.get('latitude')).toBe('37.21844');
      expect(url.searchParams.get('longitude')).toBe('9.22591');
    }
  });
  it('returns the full catalogue and validates distinct URLs for products with curated photos', async () => {
    const { api } = app();
    const response = await request(api).get('/api/surf/products');
    expect(response.status).toBe(200);
    const products: { id: string; imageUrl?: string }[] = response.body.products;
    expect(products.map(product => product.id)).toEqual([
      '8643795', '8882522', '8504033', '8403090', '8783788', '8783791',
      '8643796', '8403218', '8646336', '8486156', '8981450',
    ]);
    const photographed = products.filter(
      (product): product is { id: string; imageUrl: string } => typeof product.imageUrl === 'string',
    );
    expect(photographed.length).toBeGreaterThanOrEqual(4);
    expect(new Set(photographed.map(product => product.imageUrl)).size).toBe(photographed.length);
    for (const { imageUrl } of photographed) {
      const url = new URL(imageUrl);
      expect(url.protocol).toBe('https:');
      expect(['contents.mediadecathlon.com', 'decathlon.gp']).toContain(url.hostname);
    }
  });
  it('handles unknown spots and provider outages', async () => {
    const { api } = app();
    expect((await request(api).get('/api/surf/spots/unknown/forecast')).status).toBe(404);
    expect((await request(api).get('/api/surf/spots/biarritz/forecast')).status).toBe(502);
  });
  it('requests coastal weather and marine models for the same selected spot', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async input => {
      const url = new URL(String(input));
      expect(url.searchParams.get('latitude')).toBe('36.887');
      expect(url.searchParams.get('longitude')).toBe('10.349');
      expect(url.searchParams.get('timezone')).toBe('GMT');
      if (url.hostname === 'marine-api.open-meteo.com') {
        expect(url.pathname).toBe('/v1/marine');
        expect(url.searchParams.get('current')).toContain('sea_surface_temperature');
        return Response.json({ current: { time: '2026-12-04T06:00', wave_height: 0, wave_period: 8 } });
      }
      expect(url.hostname).toBe('api.open-meteo.com');
      expect(url.pathname).toBe('/v1/forecast');
      expect(url.searchParams.get('current')).toContain('wind_gusts_10m');
      expect(url.searchParams.get('wind_speed_unit')).toBe('kmh');
      expect(url.searchParams.get('hourly')).toBe('temperature_2m,relative_humidity_2m,wind_speed_10m');
      return Response.json({
        current: { time: '2026-12-04T06:15', temperature_2m: 18, wind_speed_10m: 15 },
        hourly: {
          time: ['2026-12-04T06:00', '2026-12-04T07:00', '2026-12-04T08:00'],
          temperature_2m: [18, 19, 20], relative_humidity_2m: [70, 63], wind_speed_10m: [15, 0, 10],
        },
      });
    });
    const response = await request(app(fetcher).api).get('/api/surf/spots/la-marsa/forecast');
    expect(response.status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.current).toMatchObject({ time: '2026-12-04T06:00', wave_height: 0, swell_wave_height: null });
    expect(response.body.weather).toMatchObject({ time: '2026-12-04T06:15', temperature_2m: 18, wind_speed_10m: 15, wind_gusts_10m: null });
    expect(response.body.hourly).toEqual([
      { time: '2026-12-04T07:00', temperature_2m: 19, relative_humidity_2m: 63, wind_speed_10m: 0 },
      { time: '2026-12-04T08:00', temperature_2m: 20, relative_humidity_2m: null, wind_speed_10m: 10 },
    ]);
  });
  it('keeps a working feed when the other is missing or invalid', async () => {
    for (const missing of ['weather', 'marine']) {
      const fetcher = vi.fn<typeof fetch>().mockImplementation(async input => {
        const marine = new URL(String(input)).pathname === '/v1/marine';
        if (marine && missing === 'marine') return Response.json({ current: { time: 'bad', wave_height: 1 } });
        if (!marine && missing === 'weather') throw new Error('Connection error');
        return Response.json({ current: { time: '2026-12-04T06:00', ...(marine ? { wave_height: 1 } : { temperature_2m: 20 }) } });
      });
      const response = await request(app(fetcher).api).get('/api/surf/spots/hammamet/forecast');
      expect(response.status).toBe(200);
      expect(response.body[missing === 'marine' ? 'current' : 'weather']).toBeNull();
      expect(response.body[missing === 'marine' ? 'weather' : 'current']).not.toBeNull();
    }
  });
  it('requires authentication and validates the idempotency key', async () => {
    const { api, create } = app();
    expect((await request(api).get('/api/surf/sessions')).status).toBe(401);
    const body = { clientId: '0d8f5732-5e0f-4b51-bd4e-86dd9eac7400', spot: 'Biarritz', minutes: 60, notes: '', recordedAt: '2026-12-04T10:00:00Z' };
    expect((await request(api).post('/api/surf/sessions').set('Authorization', 'Bearer valid').send(body)).status).toBe(400);
    const saved = await request(api).post('/api/surf/sessions').set('Authorization', 'Bearer valid').set('Idempotency-Key', body.clientId).send(body);
    expect(saved.status).toBe(201); expect(saved.body.session.ownerId).toBeUndefined();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ ownerId: 'account-a', clientId: body.clientId }) }));
  });
  it('lists only the authenticated account sessions', async () => {
    const { api, findMany } = app();
    expect((await request(api).get('/api/surf/sessions').set('Authorization', 'Bearer valid')).status).toBe(200);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ownerId: 'account-a' } }));
  });
  it('replays an identical session and rejects reuse with different data', async () => {
    const body = { clientId: '0d8f5732-5e0f-4b51-bd4e-86dd9eac7400', spot: 'Biarritz', minutes: 60, notes: '', recordedAt: '2026-12-04T10:00:00Z' };
    const canonical = { ...body, recordedAt: new Date(body.recordedAt) };
    const payloadHash = createHash('sha256').update(JSON.stringify({ ...canonical, recordedAt: canonical.recordedAt.toISOString() })).digest('hex');
    const database = { surfSession: { create: vi.fn().mockRejectedValue(new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: '6.19.0' })), findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 'stored', ownerId: 'account-a', payloadHash, ...canonical }) } } as unknown as PrismaClient;
    const api = express(); api.use(express.json()); api.use('/api/surf', createSurfRouter({ database, verifyToken: async () => ({ subject: 'account-a' }) }));
    const send = (payload: typeof body) => request(api).post('/api/surf/sessions').set('Authorization', 'Bearer valid').set('Idempotency-Key', body.clientId).send(payload);
    expect((await send(body)).status).toBe(200);
    expect((await send({ ...body, minutes: 90 })).status).toBe(409);
  });
  it('requires authenticated, validated, account-owned data decisions', async () => {
    const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'decision-id', ...data, createdAt: new Date() }));
    const findMany = vi.fn(async () => []);
    const database = { dataDecision: { create, findMany } } as unknown as PrismaClient;
    const api = express(); api.use(express.json()); api.use('/api/surf', createSurfRouter({ database, verifyToken: async () => ({ subject: 'account-a' }) }));
    const body = { clientId: '0d8f5732-5e0f-4b51-bd4e-86dd9eac7400', source: 'Open-Meteo', metric: 'wave_height', originalValue: 40, proposedValue: 4, action: 'reject', reason: 'Review' };
    expect((await request(api).post('/api/surf/decisions').send(body)).status).toBe(401);
    expect((await request(api).post('/api/surf/decisions').set('Authorization', 'Bearer valid').set('Idempotency-Key', body.clientId).send({ ...body, action: 'overwrite' })).status).toBe(400);
    const saved = await request(api).post('/api/surf/decisions').set('Authorization', 'Bearer valid').set('Idempotency-Key', body.clientId).send(body);
    expect(saved.status).toBe(201); expect(saved.body.decision.ownerId).toBeUndefined();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ ownerId: 'account-a' }) }));
    await request(api).get('/api/surf/decisions').set('Authorization', 'Bearer valid');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ownerId: 'account-a' } }));
  });
});

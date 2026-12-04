import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { Prisma, type PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { createSurfRouter } from '../src/routes/surf.js';

function app() {
  const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'server-id', ...data, createdAt: new Date() }));
  const findMany = vi.fn(async () => []);
  const database = { surfSession: { create, findMany } } as unknown as PrismaClient;
  const api = express(); api.use(express.json());
  api.use('/api/surf', createSurfRouter({ database, verifyToken: async token => { if (token !== 'valid') throw new Error(); return { subject: 'account-a' }; }, fetchForecast: vi.fn(async () => new Response('unavailable', { status: 503 })) as typeof fetch }));
  return { api, create, findMany };
}
describe('surf API', () => {
  it('filters spots and labels product prices as examples', async () => {
    const { api } = app();
    const spots = await request(api).get('/api/surf/spots?q=biarritz');
    expect(spots.body.spots).toHaveLength(1); expect(spots.body.spots[0].id).toBe('biarritz');
    const products = await request(api).get('/api/surf/products?category=wetsuit');
    expect(products.body.pricesAreLive).toBe(false); expect(products.body.products).toHaveLength(1);
  });
  it('provides a distinct product photo URL for each catalogue SKU', async () => {
    const { api } = app();
    const response = await request(api).get('/api/surf/products');
    expect(response.status).toBe(200);
    const products: { id: string; imageUrl: string }[] = response.body.products;
    expect(products.map(product => product.id)).toEqual(['8643795', '8882522', '8504033', '8403090']);
    expect(new Set(products.map(product => product.imageUrl)).size).toBe(products.length);
    for (const { imageUrl } of products) {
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

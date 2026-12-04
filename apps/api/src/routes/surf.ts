import { createHash } from 'node:crypto';
import { coastalPoints } from '@ocean-pulse/shared';
import { Router } from 'express';
import { z } from 'zod';
import { Prisma, type PrismaClient } from '@prisma/client';
import { createBearerAuthenticator, type TokenVerifier } from '../auth/token-verifier.js';

const products = [
  { id: '8643795', category: 'surfboard', name: 'OLAIAN 100 reinforced 7’5” foam surfboard + leash', price: 279.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/surf-mousse-100-renforce-7-5-84-l-leash/332610/m8643795', imageUrl: 'https://decathlon.gp/cdn/shop/files/pic_4900e0cb-7970-48c3-aa09-9479ba13eb55.jpg?v=1793260912&width=640' },
  { id: '8882522', category: 'leash', name: 'Decathlon 500 7’ surf leash', price: 19.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/leash-surf-7-500-diametre-7mm-noir/355022/c382m8882522', imageUrl: 'https://contents.mediadecathlon.com/p2793480/k$0504432e41f1f68706ce2db97778e6bc/picture.jpg?f=640x0' },
  { id: '8504033', category: 'wetsuit', name: 'OLAIAN 100 men’s 4/3 mm surf wetsuit', price: 94.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/combinaison-surf-100-backzip-neoprene-4-3-mm-homme-noire/302292/c381c177m8504033', imageUrl: 'https://contents.mediadecathlon.com/p2986408/k$393e28b2510c508bab4d3a7cc46a3a88/picture.jpg?f=640x0' },
  { id: '8403090', category: 'boots', name: 'OLAIAN 500 3 mm surf boots', price: 29.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/chaussons-surf-bottillons-500-neoprene-zip-3-mm-noir-gris/150594/c1m8403090', imageUrl: 'https://contents.mediadecathlon.com/p1300267/k$6ee0d37da87cf809526f32efd2b21bbf/picture.jpg?f=640x0' },

  { id: '8783788', category: 'surfboard', name: 'OLAIAN foam surfboard 7’ - 500 orange', price: 139.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/planche-de-surf-mousse-7-500-orange/309242/c20m8783788' },
  { id: '8783791', category: 'surfboard', name: 'OLAIAN foam surfboard 7’8” - 500 blue', price: 159.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/planche-de-surf-mousse-7-8-500-bleu/309235/c5m8783791' },
  { id: '8643796', category: 'surfboard', name: 'OLAIAN reinforced 8’2” 100 L foam surfboard + leash', price: 299.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/surf-mousse-100-renforce-8-2-100-l-leash/332611/m8643796' },
  { id: '8403218', category: 'wetsuit', name: 'OLAIAN 100 men’s 1.5 mm surf shorty', price: 24.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/combinaison-surf-shorty-100-neoprene-1-5mm-homme-bleu-marine/170575/c364c218m8403218' },
  { id: '8646336', category: 'wetsuit', name: 'OLAIAN 900 men’s 4/3 mm surf wetsuit', price: 139.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/combinaison-surf-neoprene-4-3-mm-homme-900-noir/333328/c382m8646336' },
  { id: '8486156', category: 'boots', name: 'OLAIAN 500 low surf boots 2 mm', price: 24.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/chaussons-bas-surf-500-neoprene-2mm-gris-noir/179834/c1m8486156' },
  { id: '8981450', category: 'poncho', name: 'OLAIAN 500 adult surf poncho - Lumi green', price: 24.99, currency: 'EUR', url: 'https://www.decathlon.fr/p/poncho-de-plage-surf-adulte-a-partir-de-150-cm-500-lumi-vert/348742/c228c48c295m8981450' },
];
const sessionSchema = z.object({ clientId: z.string().uuid(), spot: z.string().trim().min(1).max(100), minutes: z.number().int().min(10).max(600), notes: z.string().trim().max(500).default(''), recordedAt: z.string().datetime({ offset: true }) }).strict();
const decisionSchema = z.object({ clientId: z.string().uuid(), source: z.string().trim().min(1).max(200), metric: z.string().trim().min(1).max(100), originalValue: z.number().finite(), proposedValue: z.number().finite(), action: z.enum(['accept', 'reject']), reason: z.string().trim().max(500).default('') }).strict();
const failure = (code: string, message: string) => ({ error: { code, message } });

const marineForecast = {
  endpoint: 'https://marine-api.open-meteo.com/v1/marine',
  fields: ['wave_height', 'wave_period', 'swell_wave_height', 'sea_surface_temperature'],
};
const coastalWeather = {
  endpoint: 'https://api.open-meteo.com/v1/forecast',
  fields: ['temperature_2m', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m'],
  hourlyFields: ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m'],
  units: { temperature_unit: 'celsius', wind_speed_unit: 'kmh' },
};
const currentSection = z.object({ current: z.record(z.unknown()), hourly: z.record(z.unknown()).optional().catch(undefined) });
const utcModelTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;

const reading = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;

function nextWeatherHours(hourly: Record<string, unknown> | undefined, currentTime: string) {
  if (!Array.isArray(hourly?.time)) return [];
  const at = (values: unknown, index: number) => Array.isArray(values) ? reading(values[index]) : null;
  const cutoff = Date.parse(currentTime + 'Z');
  return hourly.time.flatMap((time: unknown, index) => {
    if (typeof time !== 'string' || !utcModelTime.test(time) || !(Date.parse(time + 'Z') > cutoff)) return [];
    const values = {
      temperature_2m: at(hourly.temperature_2m, index),
      relative_humidity_2m: at(hourly.relative_humidity_2m, index),
      wind_speed_10m: at(hourly.wind_speed_10m, index),
    };
    return Object.values(values).some(value => value !== null) ? [{ time, ...values }] : [];
  }).slice(0, 6);
}

async function fetchModel(
  fetcher: typeof fetch,
  spot: { latitude: number; longitude: number },
  model: { endpoint: string; fields: string[]; hourlyFields?: string[]; units?: Record<string, string> },
) {
  const url = new URL(model.endpoint);
  url.search = new URLSearchParams({
    latitude: String(spot.latitude), longitude: String(spot.longitude),
    current: model.fields.join(','), timezone: 'GMT', ...model.units,
    ...(model.hourlyFields ? { hourly: model.hourlyFields.join(','), forecast_days: '2' } : {}),
  }).toString();
  try {
    const response = await fetcher(url.toString(), { signal: AbortSignal.timeout(7500) });
    if (!response.ok) return null;
    const parsed = currentSection.safeParse(await response.json());
    if (!parsed.success) return null;
    const { current } = parsed.data;
    const time = current.time;
    if (typeof time !== 'string' || !utcModelTime.test(time) || !Number.isFinite(Date.parse(time + 'Z'))) return null;
    const values = Object.fromEntries(model.fields.map(field => [field, reading(current[field])]));
    if (Object.values(values).every(value => value === null)) return null;
    return { values: { time, ...values }, hourly: model.hourlyFields ? nextWeatherHours(parsed.data.hourly, time) : [] };
  } catch { return null; }
}

export function createSurfRouter(deps: { database: PrismaClient; verifyToken: TokenVerifier; fetchForecast?: typeof fetch }) {
  const router = Router();
  router.get('/products', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.toLowerCase() : '';
    res.json({ source: 'Curated Decathlon France product links', pricesAreLive: false, apiStatus: 'pending_approval', apiNotice: 'Decathlon product API access requires approval. This curated catalogue can be replaced by live API results once access is approved.', products: products.filter(p => !category || p.category === category) });
  });
  router.get('/spots', (req, res) => {
    const normalise = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const q = typeof req.query.q === 'string' ? normalise(req.query.q.trim().slice(0, 100)) : '';
    res.json({ source: 'Ocean Pulse coastal forecast points', spots: coastalPoints.filter(spot => normalise(spot.name).includes(q) || spot.id.includes(q)) });
  });
  router.get('/spots/:id/forecast', async (req, res) => {
    const spot = coastalPoints.find(s => s.id === req.params.id);
    if (!spot) { res.status(404).json(failure('NOT_FOUND', 'Spot not found.')); return; }
    const fetcher = deps.fetchForecast ?? fetch;
    const [current, weather] = await Promise.all([
      fetchModel(fetcher, spot, marineForecast),
      fetchModel(fetcher, spot, coastalWeather),
    ]);
    if (!current && !weather) {
      res.status(502).json(failure('FORECAST_UNAVAILABLE', 'Forecast is temporarily unavailable.'));
      return;
    }
    res.set('Cache-Control', 'no-store').json({
      spot, source: 'Open-Meteo Marine', weatherSource: 'Open-Meteo Weather',
      retrievedAt: new Date().toISOString(), timezone: 'GMT',
      units: { wave_height: 'm', wave_period: 's', swell_wave_height: 'm', sea_surface_temperature: '°C', temperature_2m: '°C', wind_speed_10m: 'km/h', wind_gusts_10m: 'km/h', wind_direction_10m: '°', relative_humidity_2m: '%' },
      current: current?.values ?? null, weather: weather?.values ?? null, hourly: weather?.hourly ?? [], notice: 'Model forecast; not a safety assessment.',
    });
  });
  const authenticate = createBearerAuthenticator(deps.verifyToken);
  router.use('/sessions', async (req, res, next) => { try { res.locals.identity = await authenticate(req.header('authorization')); next(); } catch { res.status(401).json(failure('AUTHENTICATION_REQUIRED', 'A valid access token is required.')); } });
  router.get('/sessions', async (_req, res, next) => { try { const ownerId = (res.locals.identity as { subject: string }).subject; const sessions = await deps.database.surfSession.findMany({ where: { ownerId }, orderBy: { recordedAt: 'desc' }, take: 100 }); res.json({ sessions: sessions.map(({ ownerId: _ownerId, payloadHash: _hash, ...session }) => session) }); } catch (error) { next(error); } });
  router.post('/sessions', async (req, res, next) => {
    const input = sessionSchema.safeParse(req.body);
    if (!input.success || req.header('idempotency-key') !== input.data.clientId || !Number.isFinite(Date.parse(input.data.recordedAt))) { res.status(400).json(failure('INVALID_SESSION', 'Provide a valid session and matching Idempotency-Key.')); return; }
    const ownerId = (res.locals.identity as { subject: string }).subject;
    const data = { ...input.data, recordedAt: new Date(input.data.recordedAt) };
    const payloadHash = createHash('sha256').update(JSON.stringify({ ...data, recordedAt: data.recordedAt.toISOString() })).digest('hex');
    try {
      let row; let replay = false;
      try { row = await deps.database.surfSession.create({ data: { ...data, ownerId, payloadHash } }); }
      catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        row = await deps.database.surfSession.findUniqueOrThrow({ where: { ownerId_clientId: { ownerId, clientId: data.clientId } } }); replay = true;
        if (row.payloadHash !== payloadHash) { res.status(409).json(failure('IDEMPOTENCY_CONFLICT', 'This session ID was used for different data.')); return; }
      }
      const { ownerId: _ownerId, payloadHash: _hash, ...session } = row;
      res.status(replay ? 200 : 201).json({ session });
    } catch (error) { next(error); }
  });
  router.use('/decisions', async (req, res, next) => { try { res.locals.identity = await authenticate(req.header('authorization')); next(); } catch { res.status(401).json(failure('AUTHENTICATION_REQUIRED', 'A valid access token is required.')); } });
  router.get('/decisions', async (_req, res, next) => { try { const ownerId = (res.locals.identity as { subject: string }).subject; const rows = await deps.database.dataDecision.findMany({ where: { ownerId }, orderBy: { createdAt: 'desc' }, take: 100 }); res.json({ decisions: rows.map(({ ownerId: _ownerId, payloadHash: _hash, ...row }) => row) }); } catch (error) { next(error); } });
  router.post('/decisions', async (req, res, next) => {
    const input = decisionSchema.safeParse(req.body);
    if (!input.success || req.header('idempotency-key') !== input.data.clientId) { res.status(400).json(failure('INVALID_DECISION', 'Provide a valid decision and matching Idempotency-Key.')); return; }
    const ownerId = (res.locals.identity as { subject: string }).subject;
    const payloadHash = createHash('sha256').update(JSON.stringify(input.data)).digest('hex');
    try {
      let row; let replay = false;
      try { row = await deps.database.dataDecision.create({ data: { ...input.data, ownerId, payloadHash } }); }
      catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        row = await deps.database.dataDecision.findUniqueOrThrow({ where: { ownerId_clientId: { ownerId, clientId: input.data.clientId } } }); replay = true;
        if (row.payloadHash !== payloadHash) { res.status(409).json(failure('IDEMPOTENCY_CONFLICT', 'This decision ID was used for different data.')); return; }
      }
      const { ownerId: _ownerId, payloadHash: _hash, ...decision } = row;
      res.status(replay ? 200 : 201).json({ decision });
    } catch (error) { next(error); }
  });
  return router;
}

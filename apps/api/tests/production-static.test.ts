import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'surfquest-web-test-'));
  await mkdir(join(folder, '.vite'));
  await writeFile(join(folder, 'index.html'), '<!doctype html><title>SurfQuest</title>');
  await writeFile(join(folder, '.vite', 'manifest.json'), '{"entry":{}}');
});
afterAll(async () => { if (folder) await rm(folder, { recursive: true, force: true }); });
describe('production frontend hosting', () => {
  it('serves the app and offline manifest while preserving missing API routes', async () => {
    const app = createApp({ webDistPath: folder });
    expect((await request(app).get('/').set('Accept', 'text/html')).text).toContain('SurfQuest');
    expect((await request(app).get('/.vite/manifest.json')).body).toEqual({ entry: {} });
    expect((await request(app).get('/api/missing').set('Accept', 'text/html')).status).toBe(404);
  });
});

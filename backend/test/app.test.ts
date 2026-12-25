import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { YouTube } from '../src/youtube.js';

const youtube: YouTube = {
  search: async () => [],
  lookup: async () => ({ ok: false, reason: 'video_unavailable' }),
};

describe('createApp', () => {
  it('responde GET /api/health', async () => {
    const app = createApp({ config: { port: 3000, staticDir: null }, youtube });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe('createApp com staticDir', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'solta-'));
  const staticDir = path.join(root, 'browser');
  mkdirSync(staticDir);
  writeFileSync(path.join(staticDir, 'index.html'), '<app-root></app-root>');
  writeFileSync(path.join(staticDir, 'main-ABC.js'), 'console.log(1)');
  writeFileSync(path.join(root, 'package.json'), '{"segredo":true}');
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  const app = createApp({ config: { port: 3000, staticDir }, youtube });

  it.each(['/', '/index.html', '/festa/AB2C', '/tv/AB2C'])(
    'devolve o index.html sem cache em GET %s',
    async (url) => {
      const res = await request(app).get(url);
      expect(res.status).toBe(200);
      expect(res.text).toBe('<app-root></app-root>');
      expect(res.headers['cache-control']).toBe('no-cache');
    },
  );

  it('serve os arquivos do build com o cache padrão', async () => {
    const res = await request(app).get('/main-ABC.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).not.toBe('no-cache');
  });

  it('não devolve HTML no lugar de um arquivo que não existe', async () => {
    const res = await request(app).get('/main-XYZ.js');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('<app-root>');
  });

  it.each(['/api', '/api/inexistente'])('devolve 404 em JSON em GET %s', async (url) => {
    const res = await request(app).get(url);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'not_found' });
  });

  it('não devolve arquivo de fora do staticDir', async () => {
    const res = await request(app).get('/..%2f..%2fpackage.json');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('segredo');
    const sibling = await request(app).get('/..%2fpackage.json');
    expect(sibling.status).toBe(404);
    expect(sibling.text).not.toContain('segredo');
  });

  it.each(['/', '/festa/AB2C'])('responde HEAD %s', async (url) => {
    const res = await request(app).head(url);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('pede upgrade em GET /ws por HTTP comum', async () => {
    const res = await request(app).get('/ws');
    expect(res.status).toBe(426);
    expect(res.text).not.toContain('<app-root>');
  });

  it('sem index.html, devolve 404 sem revelar o caminho', async () => {
    const empty = path.join(root, 'vazio');
    mkdirSync(empty);
    const broken = createApp({ config: { port: 3000, staticDir: empty }, youtube });
    const res = await request(broken).get('/');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('vazio');
    expect(res.text).not.toContain('ENOENT');
  });

  it('com staticDir null, GET / devolve 404', async () => {
    const bare = createApp({ config: { port: 3000, staticDir: null }, youtube });
    expect((await request(bare).get('/')).status).toBe(404);
  });
});

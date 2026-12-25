import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { YouTube } from '../src/youtube.js';

const results = [{ videoId: 'dQw4w9WgXcQ', title: 'T', channel: 'C', durationLabel: '3:45' }];

function appWith(search: YouTube['search']) {
  const youtube: YouTube = {
    search,
    lookup: async () => ({ ok: false, reason: 'video_unavailable' }),
  };
  return createApp({ config: { port: 3000, staticDir: null }, youtube });
}

describe('GET /api/search', () => {
  it('repassa a lista da busca', async () => {
    const search = vi.fn(async () => results);
    const res = await request(appWith(search)).get('/api/search').query({ q: 'evidencias' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual(results);
    expect(search).toHaveBeenCalledWith('evidencias');
  });

  it.each([{}, { q: '   ' }, { q: 'a'.repeat(101) }])('400 para %o', async (query) => {
    const search = vi.fn(async () => results);
    const res = await request(appWith(search)).get('/api/search').query(query);
    expect(res.status).toBe(400);
    expect(search).not.toHaveBeenCalled();
  });

  it('502 quando a busca lança', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = appWith(() => Promise.reject(new Error('youtube fora')));
    const res = await request(app).get('/api/search?q=x');
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: 'search_failed' });
    log.mockRestore();
  });
});

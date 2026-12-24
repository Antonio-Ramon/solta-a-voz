import request from 'supertest';
import { describe, expect, it } from 'vitest';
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

import express, { type Express } from 'express';
import type { Config } from './config.js';
import type { YouTube } from './youtube.js';

export interface AppDeps {
  config: Config;
  youtube: YouTube;
}

export function createApp({ youtube }: AppDeps): Express {
  const app = express();
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/api/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 100) {
      res.status(400).json({ error: 'invalid_query' });
      return;
    }
    try {
      res.json(await youtube.search(q));
    } catch (error) {
      console.error('Falha na busca do YouTube:', error);
      res.status(502).json({ error: 'search_failed' });
    }
  });
  return app;
}

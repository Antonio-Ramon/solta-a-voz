import express, { type Express } from 'express';
import type { Config } from './config.js';

export interface AppDeps {
  config: Config;
  youtube?: unknown; // o tipo `YouTube` chega com a busca
}

export function createApp(_deps: AppDeps): Express {
  const app = express();
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  return app;
}

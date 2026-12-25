import path from 'node:path';
import express, { type Express } from 'express';
import type { Config } from './config.js';
import type { YouTube } from './youtube.js';

export interface AppDeps {
  config: Config;
  youtube: YouTube;
}

export function createApp({ config, youtube }: AppDeps): Express {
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
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });
  if (config.staticDir) serveFrontend(app, config.staticDir);
  return app;
}

/** Serve o build do Angular; rotas sem extensão caem no index.html, que o Angular roteia. */
function serveFrontend(app: Express, staticDir: string): void {
  // O index.html não pode ficar em cache, senão um deploy novo não é percebido.
  const noCache = { 'Cache-Control': 'no-cache' };
  app.use(
    express.static(staticDir, {
      setHeaders: (res, file) => {
        if (path.basename(file) === 'index.html') res.set(noCache);
      },
    }),
  );
  // o upgrade do WebSocket não passa pelo Express; aqui só chega HTTP comum
  app.get('/ws', (_req, res) => {
    res.status(426).type('text').send('Upgrade Required');
  });
  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || path.posix.extname(req.path)) {
      next();
      return;
    }
    res.sendFile('index.html', { root: staticDir, headers: noCache }, (error) => {
      // sem o callback, o Express responde com o caminho absoluto do servidor
      if (error && !res.headersSent) res.status(404).type('text').send('Not Found');
    });
  });
}

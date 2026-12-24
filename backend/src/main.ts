import { existsSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createApp } from './app.js';
import { ConfigError, loadConfig, type Config } from './config.js';
import { PartyHub } from './party/hub.js';
import { attachWebSocket } from './ws-server.js';
import { createYouTube } from './youtube.js';

let config: Config;
try {
  config = loadConfig(process.env);
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  console.error(error.message);
  process.exit(1);
}

// Sem STATIC_DIR, usa o build do front deste repositório, se ele existir.
const builtFrontend = path.resolve(import.meta.dirname, '../../frontend/dist/frontend/browser');
config.staticDir = config.staticDir
  ? path.resolve(config.staticDir)
  : existsSync(builtFrontend)
    ? builtFrontend
    : null;

const youtube = createYouTube();
const server = http.createServer(createApp({ config, youtube }));
const hub = new PartyHub({ youtube });
const wss = attachWebSocket(server, hub);
server.listen(config.port, () => {
  console.log(`Ouvindo na porta ${config.port}`);
});

// O Cloud Run manda SIGTERM a cada redução de instância.
function shutdown(): void {
  setTimeout(() => process.exit(0), 5000).unref();
  server.close(() => process.exit(0));
  // antes de fechar os sockets, para o 'close' deles não reagendar timers
  hub.dispose();
  // server.close() não encerra WebSockets; 1001 = servidor saindo
  for (const socket of wss.clients) socket.close(1001);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);

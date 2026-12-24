import http from 'node:http';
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

const youtube = createYouTube();
const server = http.createServer(createApp({ config, youtube }));
attachWebSocket(server, new PartyHub({ youtube }));
server.listen(config.port, () => {
  console.log(`Ouvindo na porta ${config.port}`);
});

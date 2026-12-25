import type http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Conn, PartyHub } from './party/hub.js';
import { parseClientMessage } from './party/messages.js';

export const HEARTBEAT_MS = 30_000;

export function attachWebSocket(
  server: http.Server,
  hub: PartyHub,
  heartbeatMs = HEARTBEAT_MS,
): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
  // quem não respondeu ao ping anterior caiu sem fechar o TCP (celular dormindo)
  const pending = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (pending.has(socket)) {
        socket.terminate(); // emite 'close', que chama hub.disconnect
        continue;
      }
      pending.add(socket);
      socket.ping();
    }
  }, heartbeatMs);
  heartbeat.unref();
  wss.on('close', () => clearInterval(heartbeat));
  server.once('close', () => wss.close());
  wss.on('connection', (socket) => {
    socket.on('pong', () => pending.delete(socket));
    const conn: Conn = {
      send: (msg) => socket.send(JSON.stringify(msg)),
      close: () => socket.close(),
    };
    socket.on('message', (data) => {
      const msg = parseClientMessage(data.toString());
      if (msg) void hub.handle(conn, msg);
      else conn.send({ type: 'error', code: 'bad_message' });
    });
    socket.on('close', () => hub.disconnect(conn));
    // sem este ouvinte, um frame inválido derrubaria o processo; o `ws` já fecha o socket
    socket.on('error', () => {});
  });
  return wss;
}

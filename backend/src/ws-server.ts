import type http from 'node:http';
import { WebSocketServer } from 'ws';
import type { Conn, PartyHub } from './party/hub.js';
import { parseClientMessage } from './party/messages.js';

export function attachWebSocket(server: http.Server, hub: PartyHub): void {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
  wss.on('connection', (socket) => {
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
}

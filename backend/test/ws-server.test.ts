import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ClientMessage, ServerMessage } from '@solta-a-voz/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { parseClientMessage } from '../src/party/messages.js';
import { PartyHub } from '../src/party/hub.js';
import { attachWebSocket } from '../src/ws-server.js';

let server: http.Server;
let hub: PartyHub;
const sockets: WebSocket[] = [];

const BEAT_MS = 200;

beforeEach(async () => {
  server = http.createServer();
  hub = new PartyHub({ youtube: { lookup: vi.fn(), search: vi.fn() } });
  attachWebSocket(server, hub, BEAT_MS);
  await new Promise<void>((resolve) => server.listen(0, resolve));
});
afterEach(async () => {
  sockets.splice(0).forEach((s) => s.terminate());
  hub.dispose();
  await new Promise((resolve) => server.close(resolve));
});

async function connect(options?: WebSocket.ClientOptions) {
  const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
  const socket = new WebSocket(url, options);
  sockets.push(socket);
  const inbox: ServerMessage[] = [];
  socket.on('message', (data) => inbox.push(JSON.parse(data.toString())));
  await new Promise((resolve) => socket.once('open', resolve));
  const next = <T extends ServerMessage['type']>(type: T) =>
    vi.waitFor(() => {
      const index = inbox.findIndex((m) => m.type === type);
      if (index < 0) throw new Error(`sem ${type}`);
      return inbox.splice(index, 1)[0] as Extract<ServerMessage, { type: T }>;
    });
  const send = (msg: ClientMessage) => socket.send(JSON.stringify(msg));
  return { socket, next, send };
}

describe('WebSocket', () => {
  it.each(['isto não é json', '{"type":"nada"}', '{"type":"guest:join"}', 'null'])(
    'responde bad_message a %s e segue aberta',
    async (raw) => {
      const client = await connect();
      client.socket.send(raw);
      expect((await client.next('error')).code).toBe('bad_message');
      client.send({ type: 'stage:open' });
      await client.next('stage:ready');
    },
  );

  it('mensagem grande demais fecha só aquela conexão', async () => {
    const big = await connect();
    const closed = new Promise((resolve) => big.socket.once('close', resolve));
    big.socket.send('x'.repeat(5000));
    expect(await closed).toBe(1009);
    const client = await connect();
    client.send({ type: 'stage:open' });
    await client.next('stage:ready');
  });

  it('fechar o socket desconecta o Convidado', async () => {
    const stage = await connect();
    stage.send({ type: 'stage:open' });
    const { code } = await stage.next('stage:ready');
    await stage.next('state');
    const phone = await connect();
    phone.send({ type: 'guest:join', code, name: 'Ana', partyName: 'Festa' });
    expect((await stage.next('state')).state.guests[0]!.connected).toBe(true);
    phone.socket.close();
    expect((await stage.next('state')).state.guests[0]!.connected).toBe(false);
  });
});

describe('heartbeat', () => {
  async function joined(options?: WebSocket.ClientOptions) {
    const stage = await connect();
    stage.send({ type: 'stage:open' });
    const { code } = await stage.next('stage:ready');
    await stage.next('state');
    const phone = await connect(options);
    phone.send({ type: 'guest:join', code, name: 'Ana', partyName: 'Festa' });
    expect((await stage.next('state')).state.guests[0]!.connected).toBe(true);
    return { stage, phone };
  }

  it('derruba quem não responde ao ping e desconecta o Convidado', async () => {
    const { stage } = await joined({ autoPong: false });
    expect((await stage.next('state')).state.guests[0]!.connected).toBe(false);
  });

  it('mantém conectado quem responde', async () => {
    const { phone } = await joined();
    // o terceiro ping só chega se os dois anteriores foram respondidos
    for (let i = 0; i < 3; i++) await new Promise((resolve) => phone.socket.once('ping', resolve));
    expect(phone.socket.readyState).toBe(WebSocket.OPEN);
  });
});

describe('parseClientMessage', () => {
  it('aceita todas as mensagens do contrato', () => {
    const all: ClientMessage[] = [
      { type: 'stage:open' },
      { type: 'stage:open', code: 'AB2C' },
      { type: 'party:peek', code: 'AB2C' },
      { type: 'guest:join', code: 'AB2C', name: 'Ana', partyName: 'Festa' },
      { type: 'guest:resume', code: 'AB2C', token: 't' },
      { type: 'request:set', video: 'v' },
      { type: 'request:remove', requestId: 'r' },
      { type: 'reaction:send', emoji: '🔥' },
      { type: 'performance:skip' },
      { type: 'party:end' },
      { type: 'song:ended', performanceId: 'p' },
      { type: 'song:error', performanceId: 'p' },
    ];
    for (const msg of all) expect(parseClientMessage(JSON.stringify(msg))).toEqual(msg);
  });
});

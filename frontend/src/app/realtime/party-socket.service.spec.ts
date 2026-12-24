import { TestBed } from '@angular/core/testing';
import type { ClientMessage, PartyState, ServerMessage } from '@solta-a-voz/shared';
import { PartySocketService, WEB_SOCKET } from './party-socket.service';

class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: ClientMessage[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.drop();
  }
  // o que o "servidor" faz
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(msg: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop() {
    this.readyState = 3;
    this.onclose?.();
  }
}

const hello = (): ClientMessage => ({ type: 'stage:open' });
const state: PartyState = {
  code: 'AB2C',
  name: 'Festa',
  phase: 'idle',
  guests: [],
  queue: [],
  performance: null,
  ranking: [],
};
const last = () => FakeSocket.instances.at(-1)!;

describe('PartySocketService', () => {
  let service: PartySocketService;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.instances = [];
    TestBed.configureTestingModule({ providers: [{ provide: WEB_SOCKET, useValue: FakeSocket }] });
    service = TestBed.inject(PartySocketService);
    service.connect(hello);
  });

  afterEach(() => vi.useRealTimers());

  it('envia hello() ao abrir', () => {
    expect(last().url).toBe(`ws://${location.host}/ws`);
    expect(service.connected()).toBe(false);
    last().open();
    expect(service.connected()).toBe(true);
    expect(last().sent).toEqual([{ type: 'stage:open' }]);
  });

  it('send só envia com o socket aberto', () => {
    service.send({ type: 'party:end' });
    expect(last().sent).toEqual([]);
    last().open();
    service.send({ type: 'party:end' });
    expect(last().sent).toContainEqual({ type: 'party:end' });
  });

  it('state atualiza o signal e é emitido em messages$', () => {
    const seen: ServerMessage[] = [];
    service.messages$.subscribe((msg) => seen.push(msg));
    last().open();
    last().receive({ type: 'state', state });
    expect(service.state()).toEqual(state);
    expect(seen).toEqual([{ type: 'state', state }]);
  });

  it('error preenche lastError até a próxima mensagem que não seja erro', () => {
    last().open();
    last().receive({ type: 'error', code: 'name_taken' });
    expect(service.lastError()).toBe('name_taken');
    last().receive({ type: 'state', state });
    expect(service.lastError()).toBeNull();
  });

  it('reconecta com atrasos de 1 s, 2 s, 5 s, 5 s e reenvia hello()', () => {
    last().open();
    for (const [index, delay] of [1000, 2000, 5000, 5000].entries()) {
      last().drop();
      expect(service.connected()).toBe(false);
      vi.advanceTimersByTime(delay - 1);
      expect(FakeSocket.instances).toHaveLength(index + 1);
      vi.advanceTimersByTime(1);
      expect(FakeSocket.instances).toHaveLength(index + 2);
    }
    last().open();
    expect(last().sent).toEqual([{ type: 'stage:open' }]);
    // abriu: o atraso volta para 1 s
    last().drop();
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.instances).toHaveLength(6);
  });

  it('após stage:replaced não reconecta', () => {
    last().open();
    last().receive({ type: 'stage:replaced' });
    last().drop();
    vi.advanceTimersByTime(60_000);
    expect(service.replaced()).toBe(true);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('após guest:replaced não reconecta', () => {
    last().open();
    last().receive({ type: 'guest:replaced' });
    last().drop();
    vi.advanceTimersByTime(60_000);
    expect(service.replaced()).toBe(true);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('ignora quadro malformado', () => {
    last().open();
    expect(() => last().onmessage!({ data: '{oops' })).not.toThrow();
    last().receive({ type: 'state', state });
    expect(service.state()).toEqual(state);
  });

  it('close() cancela a reconexão', () => {
    last().drop();
    service.close();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('connect de novo substitui a conexão anterior e limpa o estado', () => {
    const first = last();
    first.open();
    first.receive({ type: 'state', state });
    service.connect(hello);
    expect(first.readyState).toBe(3);
    expect(service.state()).toBeNull();
    first.receive({ type: 'state', state });
    expect(service.state()).toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it('destruir o serviço fecha o socket', () => {
    const socket = last();
    TestBed.resetTestingModule();
    expect(socket.readyState).toBe(3);
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
  });
});

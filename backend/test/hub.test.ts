import type { PartyState, ServerMessage } from '@solta-a-voz/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_PARTY_GRACE_MS, MAX_PARTIES, PARTY_IDLE_MS, PartyHub, RESULTS_MS, type Conn } from '../src/party/hub.js';
import { HOST_GRACE_MS, MAX_GUESTS_PER_PARTY } from '../src/party/party.js';
import type { VideoLookup, YouTube } from '../src/youtube.js';

const VIDEO = 'dQw4w9WgXcQ';
const found: VideoLookup = { ok: true, song: { videoId: VIDEO, title: 'T', channel: 'C' } };

class FakeConn implements Conn {
  messages: ServerMessage[] = [];
  closed = false;
  send(msg: ServerMessage) {
    this.messages.push(msg);
  }
  close() {
    this.closed = true;
  }
  of<T extends ServerMessage['type']>(type: T) {
    return this.messages.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
  }
  get state(): PartyState {
    return this.of('state').at(-1)!.state;
  }
  get error() {
    return this.of('error').at(-1)?.code;
  }
  take() {
    return this.messages.splice(0).map((m) => m.type);
  }
}

let lookup: ReturnType<typeof vi.fn<YouTube['lookup']>>;
let hub: PartyHub;

beforeEach(() => {
  vi.useFakeTimers();
  lookup = vi.fn<YouTube['lookup']>().mockResolvedValue(found);
  hub = new PartyHub({ youtube: { lookup, search: vi.fn() } });
});
afterEach(() => {
  hub.dispose();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function openStage() {
  const stage = new FakeConn();
  await hub.handle(stage, { type: 'stage:open' });
  return { stage, code: stage.of('stage:ready')[0]!.code };
}

async function join(code: string, name: string) {
  const conn = new FakeConn();
  await hub.handle(conn, { type: 'guest:join', code, name, partyName: 'Festa' });
  const { guestId, token } = conn.of('guest:joined')[0]!;
  return { conn, guestId, token };
}

/** Telão, Anfitriã (Ana, cantando) e Bia. */
async function playing() {
  const { stage, code } = await openStage();
  const ana = await join(code, 'Ana');
  const bia = await join(code, 'Bia');
  await hub.handle(ana.conn, { type: 'request:set', video: VIDEO });
  const performanceId = stage.state.performance!.id;
  return { stage, code, ana, bia, performanceId };
}

describe('Telão', () => {
  it('cria a Festa e recebe stage:ready antes do state', async () => {
    const { stage, code } = await openStage();
    expect(code).toHaveLength(4);
    expect(stage.messages.map((m) => m.type)).toEqual(['stage:ready', 'state']);
  });

  it('recusa código inexistente', async () => {
    const stage = new FakeConn();
    await hub.handle(stage, { type: 'stage:open', code: 'ZZZZ' });
    expect(stage.error).toBe('party_not_found');
  });

  it('é substituído pelo segundo Telão, e o close do antigo não derruba o novo', async () => {
    const { stage, code } = await openStage();
    stage.take();
    const second = new FakeConn();
    await hub.handle(second, { type: 'stage:open', code });
    expect(stage.take()).toEqual(['stage:replaced']);
    expect(stage.closed).toBe(true);
    hub.disconnect(stage);
    await join(code, 'Ana');
    expect(stage.messages).toEqual([]);
    expect(second.state.guests).toHaveLength(1);
  });
});

describe('Convidado', () => {
  it('peek normaliza o código e informa hasHost', async () => {
    const { code } = await openStage();
    const phone = new FakeConn();
    await hub.handle(phone, { type: 'party:peek', code: ` ${code.toLowerCase()} ` });
    expect(phone.messages).toEqual([{ type: 'party:info', code, name: null, hasHost: false }]);
    await join(code, 'Ana');
    await hub.handle(phone, { type: 'party:peek', code });
    expect(phone.messages.at(-1)).toEqual({ type: 'party:info', code, name: 'Festa', hasHost: true });
  });

  it('código desconhecido dá party_not_found', async () => {
    const phone = new FakeConn();
    await hub.handle(phone, { type: 'party:peek', code: 'ZZZZ' });
    await hub.handle(phone, { type: 'guest:join', code: 'ZZZZ', name: 'Ana' });
    await hub.handle(phone, { type: 'guest:resume', code: 'ZZZZ', token: 'x' });
    expect(phone.of('error').map((e) => e.code)).toEqual(Array(3).fill('party_not_found'));
  });

  it('join responde guest:joined ao autor e state a todos', async () => {
    const { stage, code } = await openStage();
    const ana = await join(code, 'Ana');
    stage.take();
    ana.conn.take();
    const bia = await join(code, 'Bia');
    expect(bia.conn.messages.map((m) => m.type)).toEqual(['guest:joined', 'state']);
    expect(ana.conn.take()).toEqual(['state']);
    expect(stage.take()).toEqual(['state']);
  });

  it('resume fecha a conexão antiga sem marcar o Convidado como desconectado', async () => {
    const { stage, code } = await openStage();
    const ana = await join(code, 'Ana');
    const phone = new FakeConn();
    await hub.handle(phone, { type: 'guest:resume', code, token: ana.token });
    expect(phone.messages.map((m) => m.type)).toEqual(['guest:joined', 'state']);
    expect(ana.conn.closed).toBe(true);
    ana.conn.take();
    hub.disconnect(ana.conn);
    expect(stage.state.guests[0]!.connected).toBe(true);
    await join(code, 'Bia');
    expect(ana.conn.messages).toEqual([]);
    expect(phone.state.guests).toHaveLength(2);
  });

  it('avisa guest:replaced à conexão antiga antes de fechar, e a nova segue recebendo state', async () => {
    const { code } = await openStage();
    const ana = await join(code, 'Ana');
    ana.conn.take();
    const phone = new FakeConn();
    await hub.handle(phone, { type: 'guest:resume', code, token: ana.token });
    expect(ana.conn.take()).toEqual(['guest:replaced']);
    expect(ana.conn.closed).toBe(true);
    phone.take();
    await join(code, 'Bia');
    expect(phone.take()).toEqual(['state']);
    expect(ana.conn.messages).toEqual([]);
  });

  it('request:set antigo com consulta lenta não sobrescreve o mais novo', async () => {
    const { code } = await openStage();
    const ana = await join(code, 'Ana');
    const bia = await join(code, 'Bia');
    await hub.handle(ana.conn, { type: 'request:set', video: VIDEO }); // ocupa o palco
    const song = (title: string): VideoLookup => ({
      ok: true,
      song: { videoId: VIDEO, title, channel: 'C' },
    });
    let finishOld!: (value: VideoLookup) => void;
    lookup
      .mockReturnValueOnce(new Promise((resolve) => (finishOld = resolve)))
      .mockResolvedValueOnce(song('nova'));

    const old = hub.handle(bia.conn, { type: 'request:set', video: VIDEO });
    await hub.handle(bia.conn, { type: 'request:set', video: VIDEO });
    finishOld(song('antiga'));
    await old;

    expect(bia.conn.state.queue.map((r) => r.song.title)).toEqual(['nova']);
  });

  it('quem não entrou não manda mensagem de Convidado', async () => {
    const { stage } = await openStage();
    const phone = new FakeConn();
    await hub.handle(phone, { type: 'request:set', video: VIDEO });
    await hub.handle(stage, { type: 'party:end' });
    expect(phone.error).toBe('forbidden');
    expect(stage.error).toBe('forbidden');
  });

  it('PartyError vai só para o autor', async () => {
    const { stage, code } = await openStage();
    await join(code, 'Ana');
    const phone = new FakeConn();
    await hub.handle(phone, { type: 'guest:join', code, name: 'ana' });
    expect(phone.error).toBe('name_taken');
    expect(stage.of('error')).toEqual([]);
  });

  it('exceção inesperada vira bad_message e é registrada', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { code } = await openStage();
    const phone = new FakeConn();
    vi.spyOn(phone, 'send').mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await hub.handle(phone, { type: 'party:peek', code });
    expect(phone.send).toHaveBeenLastCalledWith({ type: 'error', code: 'bad_message' });
    expect(log).toHaveBeenCalledOnce();
  });
});

describe('Pedido', () => {
  it('link válido consulta o YouTube e inicia a Apresentação', async () => {
    const { code } = await openStage();
    const ana = await join(code, 'Ana');
    await hub.handle(ana.conn, { type: 'request:set', video: `https://youtu.be/${VIDEO}` });
    expect(lookup).toHaveBeenCalledWith(VIDEO);
    expect(ana.conn.state.phase).toBe('playing');
  });

  it.each([
    ['bloqueado', 'video_not_embeddable', VIDEO, () => lookup.mockResolvedValue({ ok: false, reason: 'video_not_embeddable' })],
    ['texto que não é vídeo', 'video_unavailable', 'nada', () => {}],
    ['lookup que rejeita', 'video_unavailable', VIDEO, () => lookup.mockRejectedValue(new Error('rede'))],
  ] as const)('%s: erro só para o autor', async (_label, expected, video, arrange) => {
    arrange();
    const { stage, code } = await openStage();
    const ana = await join(code, 'Ana');
    await hub.handle(ana.conn, { type: 'request:set', video });
    expect(ana.conn.error).toBe(expected);
    expect(stage.of('error')).toEqual([]);
    expect(stage.state.phase).toBe('idle');
  });

  it('descarta o resultado se o Convidado caiu durante o lookup', async () => {
    let resolve!: (value: VideoLookup) => void;
    lookup.mockReturnValue(new Promise((r) => (resolve = r)));
    const { stage, code } = await openStage();
    const ana = await join(code, 'Ana');
    const pending = hub.handle(ana.conn, { type: 'request:set', video: VIDEO });
    hub.disconnect(ana.conn);
    ana.conn.take();
    resolve(found);
    await pending;
    expect(ana.conn.messages).toEqual([]);
    expect(stage.state.phase).toBe('idle');
  });
});

describe('Apresentação', () => {
  it('a Reação vai só ao Telão e o state vai a todos', async () => {
    const { stage, ana, bia } = await playing();
    await hub.handle(bia.conn, { type: 'reaction:send', emoji: '🔥' });
    expect(stage.of('reaction')).toEqual([
      { type: 'reaction', guestName: 'Bia', emoji: '🔥', positive: true },
    ]);
    expect(ana.conn.of('reaction')).toEqual([]);
    expect(bia.conn.of('reaction')).toEqual([]);
    expect(ana.conn.state.guests[1]!.reactionsLeft).toBe(4);
  });

  it('song:ended e song:error só valem vindos do Telão', async () => {
    const { stage, ana, performanceId } = await playing();
    await hub.handle(ana.conn, { type: 'song:ended', performanceId });
    await hub.handle(ana.conn, { type: 'song:error', performanceId });
    expect(ana.conn.of('error').map((e) => e.code)).toEqual(['forbidden', 'forbidden']);
    expect(stage.state.phase).toBe('playing');
    await hub.handle(stage, { type: 'song:error', performanceId });
    expect(stage.state.phase).toBe('idle');
  });

  it('avança sozinho depois do resultado', async () => {
    const { stage, performanceId } = await playing();
    await hub.handle(stage, { type: 'song:ended', performanceId });
    expect(stage.state.phase).toBe('results');
    vi.advanceTimersByTime(RESULTS_MS - 1);
    expect(stage.state.phase).toBe('results');
    vi.advanceTimersByTime(1);
    expect(stage.state.phase).toBe('idle');
  });

  it('skip no resultado avança na hora e o timer antigo não avança de novo', async () => {
    const { stage, ana, bia, performanceId } = await playing();
    await hub.handle(bia.conn, { type: 'request:set', video: VIDEO });
    await hub.handle(stage, { type: 'song:ended', performanceId });
    vi.advanceTimersByTime(RESULTS_MS / 2);
    await hub.handle(ana.conn, { type: 'performance:skip' });
    expect(stage.state.phase).toBe('playing');
    const second = stage.state.performance!.id;
    await hub.handle(stage, { type: 'song:ended', performanceId: second });
    vi.advanceTimersByTime(RESULTS_MS / 2);
    expect(stage.state.phase).toBe('results');
  });

  it('party:end encerra para todos', async () => {
    const { stage, ana, bia } = await playing();
    await hub.handle(ana.conn, { type: 'party:end' });
    for (const conn of [stage, ana.conn, bia.conn]) expect(conn.state.phase).toBe('ended');
  });
});

describe('timers da Festa', () => {
  it('passa o posto de Anfitrião após o prazo', async () => {
    const { stage, code } = await openStage();
    const ana = await join(code, 'Ana');
    const bia = await join(code, 'Bia');
    hub.disconnect(ana.conn);
    vi.advanceTimersByTime(HOST_GRACE_MS - 1);
    expect(stage.state.guests[0]!.isHost).toBe(true);
    vi.advanceTimersByTime(1);
    expect(stage.state.guests.find((g) => g.id === bia.guestId)!.isHost).toBe(true);
  });

  it('não perde a troca se chega mensagem com o prazo vencido antes do timer', async () => {
    const { stage, code } = await openStage();
    const ana = await join(code, 'Ana');
    const bia = await join(code, 'Bia');
    hub.disconnect(ana.conn);
    vi.setSystemTime(Date.now() + HOST_GRACE_MS + 1); // o relógio passa, o timer ainda não rodou
    await hub.handle(bia.conn, { type: 'request:set', video: VIDEO });
    vi.advanceTimersByTime(1);
    expect(stage.state.guests.find((g) => g.id === bia.guestId)!.isHost).toBe(true);
  });

  it('com o prazo vencido e ninguém conectado, o próximo a entrar assume', async () => {
    const { stage, code } = await openStage();
    hub.disconnect((await join(code, 'Ana')).conn);
    vi.advanceTimersByTime(HOST_GRACE_MS);
    const bia = await join(code, 'Bia');
    expect(stage.state.guests.find((g) => g.id === bia.guestId)!.isHost).toBe(true);
  });

  it('apaga a Festa sem ninguém conectado', async () => {
    const { stage, code } = await openStage();
    hub.disconnect((await join(code, 'Ana')).conn);
    hub.disconnect(stage);
    vi.advanceTimersByTime(PARTY_IDLE_MS);
    const again = new FakeConn();
    await hub.handle(again, { type: 'stage:open', code });
    expect(again.error).toBe('party_not_found');
  });

  it('mantém a Festa com conexão ativa, e a reconexão zera o prazo', async () => {
    const { stage, code } = await openStage();
    vi.advanceTimersByTime(PARTY_IDLE_MS * 2);
    hub.disconnect((await join(code, 'Ana')).conn);
    hub.disconnect(stage);
    vi.advanceTimersByTime(PARTY_IDLE_MS / 2);
    const again = new FakeConn();
    await hub.handle(again, { type: 'stage:open', code });
    vi.advanceTimersByTime(PARTY_IDLE_MS);
    expect(again.of('stage:ready')).toHaveLength(1);
    await hub.handle(again, { type: 'party:peek', code });
    expect(again.of('party:info')).toHaveLength(1);
  });
});

async function exists(code: string) {
  const conn = new FakeConn();
  await hub.handle(conn, { type: 'party:peek', code });
  return conn.of('party:info').length === 1;
}

describe('limites', () => {
  async function fill() {
    for (let i = 0; i < MAX_PARTIES; i++) await openStage();
  }

  it('recusa criar Festa além do limite', async () => {
    await fill();
    const extra = new FakeConn();
    await hub.handle(extra, { type: 'stage:open' });
    expect(extra.messages).toEqual([{ type: 'error', code: 'server_full' }]);
  });

  it('recusa o 101º Convidado, mas aceita a volta de quem já entrou', async () => {
    const { code } = await openStage();
    let last = await join(code, 'g1');
    for (let i = 2; i <= MAX_GUESTS_PER_PARTY; i++) last = await join(code, `g${i}`);
    const extra = new FakeConn();
    await hub.handle(extra, { type: 'guest:join', code, name: 'extra' });
    expect(extra.error).toBe('party_full');
    const back = new FakeConn();
    await hub.handle(back, { type: 'guest:resume', code, token: last.token });
    expect(back.of('guest:joined')).toHaveLength(1);
  });

  it('o Telão sem Convidado que cai e volta em 30 s reencontra a Festa', async () => {
    const { stage, code } = await openStage();
    hub.disconnect(stage);
    vi.advanceTimersByTime(30_000);
    const again = new FakeConn();
    await hub.handle(again, { type: 'stage:open', code });
    expect(again.of('stage:ready')).toEqual([{ type: 'stage:ready', code }]);
    vi.advanceTimersByTime(EMPTY_PARTY_GRACE_MS * 2);
    expect(await exists(code)).toBe(true);
  });

  it('apaga a Festa sem Convidado depois da tolerância', async () => {
    const { stage, code } = await openStage();
    hub.disconnect(stage);
    vi.advanceTimersByTime(EMPTY_PARTY_GRACE_MS + 60_000);
    const again = new FakeConn();
    await hub.handle(again, { type: 'stage:open', code });
    expect(again.error).toBe('party_not_found');
  });

  it('a Festa que teve Convidado segue o prazo longo', async () => {
    const { stage, code } = await openStage();
    hub.disconnect((await join(code, 'Ana')).conn);
    hub.disconnect(stage);
    vi.advanceTimersByTime(EMPTY_PARTY_GRACE_MS + 60_000);
    expect(await exists(code)).toBe(true);
    vi.advanceTimersByTime(PARTY_IDLE_MS);
    expect(await exists(code)).toBe(false);
  });

  it('uma conexão é o Telão de uma Festa só', async () => {
    const stage = new FakeConn();
    for (let i = 0; i < 1000; i++) await hub.handle(stage, { type: 'stage:open' });
    const codes = stage.of('stage:ready').map((m) => m.code);
    expect(codes).toHaveLength(1000);
    const alive = [];
    for (const code of new Set(codes)) if (await exists(code)) alive.push(code);
    expect(alive).toEqual([codes.at(-1)]);
    const { code } = await openStage();
    expect(await exists(code)).toBe(true);
  });

  it('entrar em outra Festa desliga a conexão da anterior', async () => {
    const first = await openStage();
    const ana = await join(first.code, 'Ana');
    const second = await openStage();
    await hub.handle(ana.conn, { type: 'guest:join', code: second.code, name: 'Ana', partyName: 'F' });
    expect(first.stage.state.guests[0]!.connected).toBe(false);
    await hub.handle(first.stage, { type: 'guest:join', code: second.code, name: 'Bia' });
    ana.conn.take();
    expect(await exists(first.code)).toBe(true); // teve Convidado: espera o prazo
  });

  it('responde server_full quando não sobra código', async () => {
    vi.spyOn(Map.prototype, 'has').mockReturnValue(true);
    const stage = new FakeConn();
    await hub.handle(stage, { type: 'stage:open' });
    vi.restoreAllMocks();
    expect(stage.error).toBe('server_full');
  });
});

describe('uma consulta ao YouTube por Convidado', () => {
  const ids = ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc'];
  let release: Array<() => void>;

  beforeEach(() => {
    release = [];
    lookup.mockImplementation(
      (videoId) =>
        new Promise((resolve) => {
          release.push(() => resolve({ ok: true, song: { videoId, title: 'T', channel: 'C' } }));
        }),
    );
  });

  async function burst(videos: string[]) {
    const { stage, code } = await openStage();
    const ana = await join(code, 'Ana');
    const sent = videos.map((video) => hub.handle(ana.conn, { type: 'request:set', video }));
    for (let i = 0; i < release.length; i++) {
      release[i]!();
      await vi.advanceTimersByTimeAsync(0);
    }
    await Promise.all(sent);
    return { stage, ana };
  }

  it('três escolhas seguidas: consulta a primeira e a última, e vale a última', async () => {
    const { stage, ana } = await burst(ids);
    expect(lookup.mock.calls).toEqual([[ids[0]], [ids[2]]]);
    expect(stage.state.performance!.song.videoId).toBe(ids[2]);
    expect(stage.state.queue).toEqual([]);
    expect(ana.conn.error).toBeUndefined();
  });

  it('rajada de 50 causa no máximo duas consultas', async () => {
    const { stage } = await burst(Array.from({ length: 50 }, (_, i) => ids[i % 3]!));
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(stage.state.performance!.song.videoId).toBe(ids[49 % 3]);
  });

  it('link inválido no meio descarta a escolha anterior', async () => {
    const { stage, ana } = await burst([ids[0]!, 'nada']);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(stage.state.performance).toBeNull();
    expect(ana.conn.of('error')).toHaveLength(1);
  });
});

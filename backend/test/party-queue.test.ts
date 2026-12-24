import type { ErrorCode, Song } from '@solta-a-voz/shared';
import { describe, expect, it } from 'vitest';
import { Party, PartyError } from '../src/party/party.js';

function expectError(fn: () => unknown, code: ErrorCode) {
  expect(fn).toThrow(PartyError);
  expect(fn).toThrow(expect.objectContaining({ code }));
}

const song = (videoId: string): Song => ({ videoId, title: `Música ${videoId}`, channel: 'Canal' });

// Ana é a Anfitriã.
function setup() {
  const party = new Party('AB2C');
  const ana = party.join('Ana', 'Niver da Ana', 0).guestId;
  const bia = party.join('Bia', undefined, 1).guestId;
  const caio = party.join('Caio', undefined, 2).guestId;
  return { party, ana, bia, caio };
}

// Ana cantando; Bia e Caio na Fila.
function playing() {
  const s = setup();
  s.party.setRequest(s.ana, song('a'));
  s.party.setRequest(s.bia, song('b'));
  s.party.setRequest(s.caio, song('c'));
  return s;
}

const state = (party: Party) => party.toState();
const performanceId = (party: Party) => state(party).performance!.id;

describe('Party: Pedidos e Fila', () => {
  it('com a Fila vazia e idle, o Pedido inicia a Apresentação na hora', () => {
    const { party, bia } = setup();
    party.setRequest(bia, song('b'));
    expect(state(party)).toMatchObject({
      phase: 'playing',
      queue: [],
      performance: { guestId: bia, song: song('b'), score: null },
    });
  });

  it('com Apresentação em andamento, os Pedidos entram em ordem de chegada', () => {
    const { party, bia, caio } = playing();
    expect(state(party).queue.map((r) => r.guestId)).toEqual([bia, caio]);
  });

  it('trocar de música mantém o mesmo Pedido e a mesma posição', () => {
    const { party, bia } = playing();
    const before = state(party).queue;
    party.setRequest(bia, song('b2'));
    expect(state(party).queue).toEqual([{ ...before[0], song: song('b2') }, before[1]]);
    // o estado já entregue não muda por baixo de quem o recebeu
    expect(before[0]!.song).toEqual(song('b'));
  });

  it('o Cantor faz novo Pedido e entra no fim da Fila', () => {
    const { party, ana, bia, caio } = playing();
    party.setRequest(ana, song('a2'));
    expect(state(party).queue.map((r) => r.guestId)).toEqual([bia, caio, ana]);
    expect(state(party).performance!.song).toEqual(song('a'));
  });

  it('removeRequest: dono e Anfitrião removem, outro Convidado não', () => {
    const { party, ana, bia, caio } = playing();
    const [ofBia, ofCaio] = state(party).queue;
    expectError(() => party.removeRequest(caio, ofBia!.id), 'forbidden');
    party.removeRequest(bia, ofBia!.id);
    party.removeRequest(ana, ofCaio!.id);
    expect(state(party).queue).toEqual([]);
    expectError(() => party.removeRequest(ana, 'nada'), 'request_not_found');
  });

  it('Convidado desconhecido lança guest_not_found', () => {
    const { party } = playing();
    const [first] = state(party).queue;
    expectError(() => party.setRequest('nada', song('x')), 'guest_not_found');
    expectError(() => party.removeRequest('nada', first!.id), 'guest_not_found');
    expectError(() => party.skip('nada'), 'guest_not_found');
    expectError(() => party.end('nada'), 'guest_not_found');
  });
});

describe('Party: ciclo da Apresentação', () => {
  it('finishSong vai para results uma única vez e só com o id certo', () => {
    const { party } = playing();
    const before = state(party);
    expect(party.finishSong('errado')).toBe(false);
    expect(state(party)).toEqual(before);
    expect(party.finishSong(performanceId(party))).toBe(true);
    const results = state(party);
    expect(results.phase).toBe('results');
    expect(party.finishSong(performanceId(party))).toBe(false);
    expect(party.failSong(performanceId(party))).toBe(false);
    expect(state(party)).toEqual(results);
  });

  it('advance em results chama a próxima Apresentação, com id novo', () => {
    const { party, bia, caio } = playing();
    const first = performanceId(party);
    party.finishSong(first);
    party.advance();
    expect(state(party)).toMatchObject({ phase: 'playing', performance: { guestId: bia } });
    expect(performanceId(party)).not.toBe(first);
    expect(state(party).queue.map((r) => r.guestId)).toEqual([caio]);
  });

  it('advance em results sem Fila volta para idle', () => {
    const { party, ana } = setup();
    party.setRequest(ana, song('a'));
    party.finishSong(performanceId(party));
    party.advance();
    expect(state(party)).toMatchObject({ phase: 'idle', performance: null });
  });

  it('advance fora de results não faz nada', () => {
    const { party } = playing();
    const before = state(party);
    party.advance();
    expect(state(party)).toEqual(before);
  });

  it('failSong passa direto para a próxima, sem Nota', () => {
    const { party, bia } = playing();
    const before = state(party);
    expect(party.failSong('errado')).toBe(false);
    expect(state(party)).toEqual(before);
    expect(party.failSong(performanceId(party))).toBe(true);
    expect(state(party)).toMatchObject({ phase: 'playing', performance: { guestId: bia } });
    expect(state(party).guests.map((g) => g.bestScore)).toEqual([null, null, null]);
  });

  it('skip é só do Anfitrião e avança em playing e em results', () => {
    const { party, ana, bia, caio } = playing();
    expectError(() => party.skip(bia), 'forbidden');
    party.skip(ana);
    expect(state(party).performance!.guestId).toBe(bia);
    party.finishSong(performanceId(party));
    party.skip(ana);
    expect(state(party)).toMatchObject({ phase: 'playing', performance: { guestId: caio } });
  });

  it('skip em idle não faz nada', () => {
    const { party, ana } = setup();
    party.skip(ana);
    expect(state(party)).toMatchObject({ phase: 'idle', performance: null });
  });

  it('a Apresentação começa mesmo com o Cantor desconectado', () => {
    const { party, ana, bia } = playing();
    party.disconnect(bia, 3);
    party.skip(ana);
    expect(state(party)).toMatchObject({ phase: 'playing', performance: { guestId: bia } });
  });

  it('end é só do Anfitrião e encerra a Festa', () => {
    const { party, ana, bia } = playing();
    expectError(() => party.end(bia), 'forbidden');
    party.end(ana);
    expect(state(party)).toMatchObject({ phase: 'ended', performance: null, queue: [] });
    expectError(() => party.join('Duda', undefined, 4), 'party_ended');
    expectError(() => party.setRequest(bia, song('b')), 'party_ended');
    expectError(() => party.skip(ana), 'party_ended');
  });
});

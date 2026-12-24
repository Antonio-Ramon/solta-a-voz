import { NEGATIVE_EMOJIS, POSITIVE_EMOJIS, type Song } from '@solta-a-voz/shared';
import { describe, expect, it } from 'vitest';
import { Party } from '../src/party/party.js';
import { expectError } from './helpers.js';

const song = (videoId: string): Song => ({ videoId, title: `Música ${videoId}`, channel: 'Canal' });

// Ana é a Anfitriã; ninguém na Fila.
function setup() {
  const party = new Party('AB2C');
  const ana = party.join('Ana', 'Niver da Ana', 0).guestId;
  const bia = party.join('Bia', undefined, 1).guestId;
  const caio = party.join('Caio', undefined, 2).guestId;
  return { party, ana, bia, caio };
}

const guest = (party: Party, id: string) => party.toState().guests.find((g) => g.id === id)!;
const performanceId = (party: Party) => party.toState().performance!.id;
const ranking = (party: Party) => party.toState().ranking.map((r) => [r.name, r.bestScore]);

function start(party: Party, singer: string) {
  party.setRequest(singer, song(singer));
}

// Canta uma Apresentação inteira, com as Reações dadas, e volta para idle.
function sing(party: Party, singer: string, reactions: [string, string][]) {
  start(party, singer);
  for (const [from, emoji] of reactions) party.react(from, emoji);
  party.finishSong(performanceId(party));
  party.advance();
}

const times = (n: number, from: string, emoji: string): [string, string][] =>
  Array.from({ length: n }, () => [from, emoji]);

describe('Party: Reações', () => {
  it('devolve quem reagiu e o sinal do emoji', () => {
    const { party, ana, bia } = setup();
    start(party, ana);
    expect(party.react(bia, '🔥')).toEqual({ guestName: 'Bia', emoji: '🔥', positive: true });
    expect(party.react(bia, '🍅')).toEqual({ guestName: 'Bia', emoji: '🍅', positive: false });
    expectError(() => party.react(bia, '😀'), 'invalid_emoji');
    expect(guest(party, bia).reactionsLeft).toBe(3);
  });

  it('aceita todos os emojis do contrato', () => {
    const { party, ana, bia, caio } = setup();
    start(party, ana);
    for (const emoji of POSITIVE_EMOJIS.slice(0, 5)) expect(party.react(bia, emoji).positive).toBe(true);
    expect(party.react(caio, POSITIVE_EMOJIS[5]).positive).toBe(true);
    for (const emoji of NEGATIVE_EMOJIS) expect(party.react(caio, emoji).positive).toBe(false);
  });

  it('fora de playing lança not_playing', () => {
    const { party, ana, bia } = setup();
    expectError(() => party.react(bia, '🔥'), 'not_playing');
    start(party, ana);
    party.finishSong(performanceId(party));
    expectError(() => party.react(bia, '🔥'), 'not_playing');
  });

  it('recusa o Cantor, Convidado desconhecido e Festa encerrada', () => {
    const { party, ana, bia } = setup();
    start(party, ana);
    expectError(() => party.react(ana, '🔥'), 'own_performance');
    expectError(() => party.react('nada', '🔥'), 'guest_not_found');
    party.end(ana);
    expectError(() => party.react(bia, '🔥'), 'party_ended');
  });

  it('são 5 por Convidado por Apresentação', () => {
    const { party, ana, bia, caio } = setup();
    start(party, ana);
    for (const left of [4, 3, 2, 1, 0]) {
      party.react(bia, '🔥');
      expect(guest(party, bia).reactionsLeft).toBe(left);
    }
    expectError(() => party.react(bia, '🔥'), 'no_reactions_left');
    expect(guest(party, caio).reactionsLeft).toBe(5);
    party.setRequest(caio, song('c'));
    party.skip(ana);
    expect(guest(party, bia).reactionsLeft).toBe(5);
  });
});

describe('Party: Nota e Ranking', () => {
  it('a Nota só aparece em results, como positivas menos negativas', () => {
    const { party, ana, bia } = setup();
    start(party, ana);
    for (const [from, emoji] of [...times(2, bia, '🔥'), ...times(3, bia, '👎')]) {
      party.react(from, emoji);
      expect(party.toState().performance!.score).toBeNull();
    }
    expect(guest(party, ana).bestScore).toBeNull();
    party.finishSong(performanceId(party));
    expect(party.toState().performance!.score).toBe(-1);
    expect(guest(party, ana).bestScore).toBe(-1);
  });

  it('a soma não vaza para a Apresentação seguinte', () => {
    const { party, ana, bia } = setup();
    sing(party, ana, times(3, bia, '🔥'));
    start(party, bia);
    party.finishSong(performanceId(party));
    expect(party.toState().performance!.score).toBe(0);
  });

  it('bestScore guarda a maior Nota do Cantor', () => {
    const { party, ana, bia } = setup();
    sing(party, ana, times(1, bia, '👎'));
    sing(party, ana, times(4, bia, '🔥'));
    expect(guest(party, ana).bestScore).toBe(4);
    sing(party, ana, times(1, bia, '🔥'));
    expect(guest(party, ana).bestScore).toBe(4);
  });

  it.each(['failSong', 'skip'] as const)('%s em playing não muda bestScore', (how) => {
    const { party, ana, bia } = setup();
    sing(party, ana, times(2, bia, '🔥'));
    start(party, ana);
    party.react(bia, '🔥');
    party.react(bia, '🔥');
    party.react(bia, '🔥');
    if (how === 'skip') party.skip(ana);
    else party.failSong(performanceId(party));
    expect(guest(party, ana).bestScore).toBe(2);
  });

  it('ordena por bestScore, só com quem tem Nota, inclusive em ended', () => {
    const { party, ana, bia, caio } = setup();
    expect(ranking(party)).toEqual([]);
    sing(party, bia, times(1, ana, '🔥'));
    sing(party, caio, times(3, ana, '🔥'));
    expect(party.toState().ranking).toEqual([
      { guestId: caio, name: 'Caio', bestScore: 3 },
      { guestId: bia, name: 'Bia', bestScore: 1 },
    ]);
    party.end(ana);
    expect(ranking(party)).toEqual([['Caio', 3], ['Bia', 1]]);
  });

  it('em empate, vem primeiro quem alcançou a Nota antes', () => {
    const { party, ana, bia, caio } = setup();
    sing(party, caio, times(2, bia, '🔥'));
    sing(party, ana, times(2, bia, '🔥'));
    // repetir a própria Nota não faz o Caio perder a vez
    sing(party, caio, times(2, bia, '🔥'));
    expect(ranking(party)).toEqual([['Caio', 2], ['Ana', 2]]);
    // quem sobe e empata depois fica atrás de quem já estava lá
    sing(party, ana, times(3, bia, '🔥'));
    sing(party, caio, times(3, bia, '🔥'));
    expect(ranking(party)).toEqual([['Ana', 3], ['Caio', 3]]);
  });
});

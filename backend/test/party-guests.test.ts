import { describe, expect, it } from 'vitest';
import { HOST_GRACE_MS, Party } from '../src/party/party.js';
import { expectError } from './helpers.js';

function partyWithAna() {
  const party = new Party('AB2C');
  const ana = party.join('Ana', 'Niver da Ana', 0);
  return { party, ana };
}

const guest = (party: Party, id: string) => party.toState().guests.find((g) => g.id === id)!;

describe('Party: entrada', () => {
  it('primeiro join vira Anfitrião e dá nome à Festa', () => {
    const { party } = partyWithAna();
    expect(party.toState()).toMatchObject({
      code: 'AB2C',
      name: 'Niver da Ana',
      phase: 'idle',
      queue: [],
      performance: null,
      ranking: [],
    });
    expect(party.toState().guests[0]).toMatchObject({
      name: 'Ana',
      isHost: true,
      connected: true,
      bestScore: null,
      reactionsLeft: 5,
    });
  });

  it('primeiro join sem nome da Festa lança party_name_required', () => {
    const party = new Party('AB2C');
    expectError(() => party.join('Ana', undefined, 0), 'party_name_required');
    expectError(() => party.join('Ana', '   ', 0), 'party_name_required');
    expect(party.toState().guests).toEqual([]);
  });

  it('nome da Festa com mais de 40 caracteres lança name_invalid', () => {
    expectError(() => new Party('AB2C').join('Ana', 'x'.repeat(41), 0), 'name_invalid');
  });

  it('conta o tamanho dos nomes em code points, não em unidades UTF-16', () => {
    const { party } = partyWithAna();
    party.join('🎤'.repeat(20), undefined, 0);
    expectError(() => party.join('🎤'.repeat(21), undefined, 0), 'name_invalid');
    new Party('AB2C').join('Ana', '🎉'.repeat(40), 0);
    expectError(() => new Party('AB2C').join('Ana', '🎉'.repeat(41), 0), 'name_invalid');
  });

  it('nome composto e decomposto são o mesmo nome', () => {
    const { party } = partyWithAna();
    party.join('João'.normalize('NFC'), undefined, 0);
    expectError(() => party.join('João'.normalize('NFD'), undefined, 0), 'name_taken');
  });

  it('segundo join entra como Convidado e não muda o nome da Festa', () => {
    const { party } = partyWithAna();
    const bia = party.join('Bia', 'Outra', 1);
    expect(guest(party, bia.guestId).isHost).toBe(false);
    expect(party.toState().name).toBe('Niver da Ana');
  });

  it('nome repetido lança name_taken', () => {
    const { party } = partyWithAna();
    expectError(() => party.join(' ana ', undefined, 1), 'name_taken');
  });

  it('valida o tamanho do nome após trim', () => {
    const { party } = partyWithAna();
    expectError(() => party.join('   ', undefined, 1), 'name_invalid');
    expectError(() => party.join('x'.repeat(21), undefined, 1), 'name_invalid');
    const long = party.join(`  ${'x'.repeat(20)}  `, undefined, 1);
    expect(guest(party, long.guestId).name).toBe('x'.repeat(20));
  });
});

describe('Party: reconexão', () => {
  it('resume reconecta o mesmo Convidado', () => {
    const { party, ana } = partyWithAna();
    party.disconnect(ana.guestId, 1);
    expect(party.resume(ana.token, 2)).toEqual({ guestId: ana.guestId });
    expect(guest(party, ana.guestId).connected).toBe(true);
    expectError(() => party.resume('nada', 3), 'guest_not_found');
  });

  it('disconnect marca como desconectado', () => {
    const { party, ana } = partyWithAna();
    party.disconnect(ana.guestId, 1);
    expect(guest(party, ana.guestId).connected).toBe(false);
  });
});

describe('Party: Anfitrião', () => {
  it('passa o posto ao conectado há mais tempo quando o prazo vence', () => {
    const { party, ana } = partyWithAna();
    const bia = party.join('Bia', undefined, 0);
    const caio = party.join('Caio', undefined, 0);
    party.disconnect(ana.guestId, 0);
    party.disconnect(bia.guestId, 1);
    party.resume(bia.token, 2);
    expect(party.hostDisconnectedAt()).toBe(0);
    expect(party.reassignHostIfDue(HOST_GRACE_MS - 1)).toBe(false);
    expect(party.reassignHostIfDue(HOST_GRACE_MS)).toBe(true);
    expect(guest(party, caio.guestId).isHost).toBe(true);
    expect(party.hostDisconnectedAt()).toBeNull();
  });

  it('conta o prazo a partir da última desconexão', () => {
    const { party, ana } = partyWithAna();
    party.join('Bia', undefined, 0);
    party.disconnect(ana.guestId, 0);
    party.resume(ana.token, 100);
    expect(party.hostDisconnectedAt()).toBeNull();
    party.disconnect(ana.guestId, 200);
    party.disconnect(ana.guestId, 300);
    expect(party.hostDisconnectedAt()).toBe(200);
    expect(party.reassignHostIfDue(HOST_GRACE_MS)).toBe(false);
    expect(party.reassignHostIfDue(200 + HOST_GRACE_MS)).toBe(true);
  });

  it('sem ninguém conectado, o posto fica onde está', () => {
    const { party, ana } = partyWithAna();
    party.disconnect(ana.guestId, 0);
    expect(party.reassignHostIfDue(HOST_GRACE_MS)).toBe(false);
    party.resume(ana.token, HOST_GRACE_MS + 1);
    expect(guest(party, ana.guestId).isHost).toBe(true);
  });

  it('Anfitrião que perdeu o posto volta como Convidado comum', () => {
    const { party, ana } = partyWithAna();
    party.join('Bia', undefined, 0);
    party.disconnect(ana.guestId, 0);
    party.reassignHostIfDue(HOST_GRACE_MS);
    party.resume(ana.token, HOST_GRACE_MS + 1);
    expect(party.reassignHostIfDue(HOST_GRACE_MS * 3)).toBe(false);
    expect(guest(party, ana.guestId).isHost).toBe(false);
  });
});

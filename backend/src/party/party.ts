import { randomUUID } from 'node:crypto';
import { REACTIONS_PER_PERFORMANCE, type ErrorCode, type PartyState } from '@solta-a-voz/shared';

export const HOST_GRACE_MS = 10 * 60 * 1000;

export class PartyError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

interface Guest {
  id: string;
  token: string;
  name: string;
  // início da conexão atual; null quando desconectado
  connectedSince: number | null;
  disconnectedAt: number | null;
  bestScore: number | null;
}

const nameKey = (name: string) => name.trim().toLocaleLowerCase('pt-BR');

// Domínio puro: sem IO e sem timers; o relógio chega sempre por parâmetro.
export class Party {
  private readonly guests: Guest[] = [];
  private name: string | null = null;
  private hostId: string | null = null;

  constructor(readonly code: string) {}

  join(name: string, partyName: string | undefined, now: number): { guestId: string; token: string } {
    const guestName = name.trim();
    if (guestName.length < 1 || guestName.length > 20) throw new PartyError('name_invalid');
    if (this.guests.some((g) => nameKey(g.name) === nameKey(guestName))) {
      throw new PartyError('name_taken');
    }
    const isFirst = this.guests.length === 0;
    if (isFirst) {
      const title = partyName?.trim();
      if (!title) throw new PartyError('party_name_required');
      if (title.length > 40) throw new PartyError('name_invalid');
      this.name = title;
    }
    const guest: Guest = {
      id: randomUUID(),
      token: randomUUID(),
      name: guestName,
      connectedSince: now,
      disconnectedAt: null,
      bestScore: null,
    };
    this.guests.push(guest);
    if (isFirst) this.hostId = guest.id;
    return { guestId: guest.id, token: guest.token };
  }

  resume(token: string, now: number): { guestId: string } {
    const guest = this.guests.find((g) => g.token === token);
    if (!guest) throw new PartyError('guest_not_found');
    guest.connectedSince = now;
    guest.disconnectedAt = null;
    return { guestId: guest.id };
  }

  disconnect(guestId: string, now: number): void {
    const guest = this.guests.find((g) => g.id === guestId);
    if (!guest) throw new PartyError('guest_not_found');
    guest.connectedSince = null;
    // repetir o disconnect não adia o prazo do Anfitrião
    guest.disconnectedAt ??= now;
  }

  reassignHostIfDue(now: number): boolean {
    const since = this.hostDisconnectedAt();
    if (since === null || now - since < HOST_GRACE_MS) return false;
    const [next] = this.guests
      .filter((g) => g.connectedSince !== null)
      .sort((a, b) => a.connectedSince! - b.connectedSince!);
    if (!next) return false;
    this.hostId = next.id;
    return true;
  }

  hostDisconnectedAt(): number | null {
    return this.guests.find((g) => g.id === this.hostId)?.disconnectedAt ?? null;
  }

  toState(): PartyState {
    return {
      code: this.code,
      name: this.name,
      phase: 'idle',
      guests: this.guests.map((g) => ({
        id: g.id,
        name: g.name,
        connected: g.connectedSince !== null,
        isHost: g.id === this.hostId,
        bestScore: g.bestScore,
        reactionsLeft: REACTIONS_PER_PERFORMANCE,
      })),
      queue: [],
      performance: null,
      ranking: [],
    };
  }
}

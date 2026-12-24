import { randomUUID } from 'node:crypto';
import {
  REACTIONS_PER_PERFORMANCE,
  type ErrorCode,
  type PartyState,
  type PerformanceView,
  type Phase,
  type RequestView,
  type Song,
} from '@solta-a-voz/shared';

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
  private phase: Phase = 'idle';
  private queue: RequestView[] = [];
  // a Apresentação em andamento (ou em resultado) já saiu da Fila
  private performance: PerformanceView | null = null;

  constructor(readonly code: string) {}

  join(name: string, partyName: string | undefined, now: number): { guestId: string; token: string } {
    this.assertNotEnded();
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
    const guest = this.requireGuest(guestId);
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

  setRequest(guestId: string, song: Song): void {
    this.assertNotEnded();
    this.requireGuest(guestId);
    const waiting = this.queue.find((r) => r.guestId === guestId);
    if (waiting) {
      waiting.song = song;
      return;
    }
    this.queue.push({ id: randomUUID(), guestId, song });
    if (this.phase === 'idle') this.startNext();
  }

  removeRequest(actorId: string, requestId: string): void {
    this.requireGuest(actorId);
    const index = this.queue.findIndex((r) => r.id === requestId);
    if (index < 0) throw new PartyError('request_not_found');
    if (this.queue[index]!.guestId !== actorId) this.requireHost(actorId);
    this.queue.splice(index, 1);
  }

  finishSong(performanceId: string): boolean {
    if (!this.isPlaying(performanceId)) return false;
    this.phase = 'results';
    return true;
  }

  failSong(performanceId: string): boolean {
    if (!this.isPlaying(performanceId)) return false;
    this.startNext();
    return true;
  }

  skip(actorId: string): void {
    this.assertNotEnded();
    this.requireHost(actorId);
    if (this.phase !== 'idle') this.startNext();
  }

  advance(): void {
    if (this.phase === 'results') this.startNext();
  }

  end(actorId: string): void {
    this.requireHost(actorId);
    this.phase = 'ended';
    this.queue = [];
    this.performance = null;
  }

  toState(): PartyState {
    return {
      code: this.code,
      name: this.name,
      phase: this.phase,
      guests: this.guests.map((g) => ({
        id: g.id,
        name: g.name,
        connected: g.connectedSince !== null,
        isHost: g.id === this.hostId,
        bestScore: g.bestScore,
        reactionsLeft: REACTIONS_PER_PERFORMANCE,
      })),
      queue: this.queue.map((r) => ({ ...r })),
      performance: this.performance && { ...this.performance },
      ranking: [],
    };
  }

  private startNext(): void {
    const request = this.queue.shift();
    this.performance = request
      ? { id: randomUUID(), guestId: request.guestId, song: request.song, score: null }
      : null;
    this.phase = request ? 'playing' : 'idle';
  }

  private isPlaying(performanceId: string): boolean {
    return this.phase === 'playing' && this.performance?.id === performanceId;
  }

  private assertNotEnded(): void {
    if (this.phase === 'ended') throw new PartyError('party_ended');
  }

  private requireGuest(guestId: string): Guest {
    const guest = this.guests.find((g) => g.id === guestId);
    if (!guest) throw new PartyError('guest_not_found');
    return guest;
  }

  private requireHost(actorId: string): void {
    this.requireGuest(actorId);
    if (actorId !== this.hostId) throw new PartyError('forbidden');
  }
}

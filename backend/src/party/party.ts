import { randomUUID } from 'node:crypto';
import {
  NEGATIVE_EMOJIS,
  POSITIVE_EMOJIS,
  REACTIONS_PER_PERFORMANCE,
  type ErrorCode,
  type PartyState,
  type PerformanceView,
  type Phase,
  type RankingEntry,
  type RequestView,
  type Song,
} from '@solta-a-voz/shared';

export const HOST_GRACE_MS = 10 * 60 * 1000;
// cada `state` leva todos os Convidados a todos os celulares
export const MAX_GUESTS_PER_PARTY = 100;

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
  // ordem em que o bestScore atual foi alcançado; desempata o Ranking
  bestScoreOrder: number;
}

// NFC: "João" composto e decomposto são o mesmo nome
const cleanName = (name: string) => name.normalize('NFC').trim();
const nameKey = (name: string) => cleanName(name).toLocaleLowerCase('pt-BR');
// code points, para um emoji não contar como dois caracteres
const nameLength = (name: string) => [...name].length;

// Domínio puro: sem IO e sem timers; o relógio chega sempre por parâmetro.
export class Party {
  private readonly guests: Guest[] = [];
  private name: string | null = null;
  private hostId: string | null = null;
  private phase: Phase = 'idle';
  private queue: RequestView[] = [];
  // a Apresentação em andamento (ou em resultado) já saiu da Fila
  private performance: PerformanceView | null = null;
  // Reações da Apresentação atual: saldo e quantas cada Convidado já usou
  private tally = 0;
  private readonly reactionsUsed = new Map<string, number>();
  private scoreCount = 0;

  constructor(readonly code: string) {}

  join(name: string, partyName: string | undefined, now: number): { guestId: string; token: string } {
    this.assertNotEnded();
    if (this.guests.length >= MAX_GUESTS_PER_PARTY) throw new PartyError('party_full');
    const guestName = cleanName(name);
    if (nameLength(guestName) < 1 || nameLength(guestName) > 20) throw new PartyError('name_invalid');
    if (this.guests.some((g) => nameKey(g.name) === nameKey(guestName))) {
      throw new PartyError('name_taken');
    }
    const isFirst = this.guests.length === 0;
    if (isFirst) {
      const title = cleanName(partyName ?? '');
      if (!title) throw new PartyError('party_name_required');
      if (nameLength(title) > 40) throw new PartyError('name_invalid');
      this.name = title;
    }
    const guest: Guest = {
      id: randomUUID(),
      token: randomUUID(),
      name: guestName,
      connectedSince: now,
      disconnectedAt: null,
      bestScore: null,
      bestScoreOrder: 0,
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

  react(guestId: string, emoji: string): { guestName: string; emoji: string; positive: boolean } {
    this.assertNotEnded();
    const guest = this.requireGuest(guestId);
    const positive = (POSITIVE_EMOJIS as readonly string[]).includes(emoji);
    if (!positive && !(NEGATIVE_EMOJIS as readonly string[]).includes(emoji)) {
      throw new PartyError('invalid_emoji');
    }
    if (this.phase !== 'playing') throw new PartyError('not_playing');
    if (this.performance?.guestId === guestId) throw new PartyError('own_performance');
    const used = this.reactionsUsed.get(guestId) ?? 0;
    if (used >= REACTIONS_PER_PERFORMANCE) throw new PartyError('no_reactions_left');
    this.reactionsUsed.set(guestId, used + 1);
    this.tally += positive ? 1 : -1;
    return { guestName: guest.name, emoji, positive };
  }

  finishSong(performanceId: string): boolean {
    if (!this.isPlaying(performanceId)) return false;
    this.phase = 'results';
    this.performance!.score = this.tally;
    const singer = this.requireGuest(this.performance!.guestId);
    if (singer.bestScore === null || this.tally > singer.bestScore) {
      singer.bestScore = this.tally;
      singer.bestScoreOrder = ++this.scoreCount;
    }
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
        reactionsLeft: REACTIONS_PER_PERFORMANCE - (this.reactionsUsed.get(g.id) ?? 0),
      })),
      queue: this.queue.map((r) => ({ ...r })),
      performance: this.performance && { ...this.performance },
      ranking: this.ranking(),
    };
  }

  private ranking(): RankingEntry[] {
    return this.guests
      .filter((g) => g.bestScore !== null)
      .sort((a, b) => b.bestScore! - a.bestScore! || a.bestScoreOrder - b.bestScoreOrder)
      .map((g) => ({ guestId: g.id, name: g.name, bestScore: g.bestScore! }));
  }

  private startNext(): void {
    const request = this.queue.shift();
    this.performance = request
      ? { id: randomUUID(), guestId: request.guestId, song: request.song, score: null }
      : null;
    this.phase = request ? 'playing' : 'idle';
    this.tally = 0;
    this.reactionsUsed.clear();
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

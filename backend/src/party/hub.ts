import type { ClientMessage, ServerMessage } from '@solta-a-voz/shared';
import { parseVideoId, type YouTube } from '../youtube.js';
import { generateCode, normalizeCode } from './code.js';
import { HOST_GRACE_MS, Party, PartyError } from './party.js';

export const RESULTS_MS = 10_000;
export const PARTY_IDLE_MS = 2 * 60 * 60 * 1000;
export const MAX_PARTIES = 500;
// Festa sem Convidado: tempo para o Telão voltar de uma queda de rede
export const EMPTY_PARTY_GRACE_MS = 2 * 60 * 1000;
const SWEEP_MS = 60_000;

export interface Conn {
  send(msg: ServerMessage): void;
  close(): void;
}

/** Consulta em andamento; `next` é a escolha mais nova que chegou enquanto isso. */
interface Lookup {
  next?: { conn: Conn; videoId: string | null };
}

interface Entry {
  party: Party;
  stage: Conn | null;
  guests: Map<Conn, string>; // conexão -> guestId
  lookups: Map<string, Lookup>; // guestId -> consulta em andamento
  resultsTimer: NodeJS.Timeout | undefined;
  hostTimer: NodeJS.Timeout | undefined;
  // desde quando não há ninguém conectado
  emptySince: number | null;
}

/** Dono das conexões, timers e transmissões; as regras da Festa ficam em `Party`. */
export class PartyHub {
  private readonly parties = new Map<string, Entry>();
  // mapa reverso: a que Festa cada conexão está ligada
  private readonly links = new Map<Conn, Entry>();
  private readonly sweeper: NodeJS.Timeout;

  constructor(private readonly deps: { youtube: YouTube }) {
    this.sweeper = setInterval(() => this.sweep(), SWEEP_MS);
    this.sweeper.unref();
  }

  async handle(conn: Conn, msg: ClientMessage): Promise<void> {
    try {
      await this.dispatch(conn, msg);
    } catch (error) {
      if (error instanceof PartyError) {
        conn.send({ type: 'error', code: error.code });
        return;
      }
      console.error('Falha ao tratar mensagem:', error);
      conn.send({ type: 'error', code: 'bad_message' });
    }
  }

  /** `moved`: a conexão não caiu, só trocou de Festa. */
  disconnect(conn: Conn, moved = false): void {
    const entry = this.links.get(conn);
    if (!entry) return;
    this.links.delete(conn);
    const guestId = entry.guests.get(conn);
    if (guestId === undefined) {
      entry.stage = null;
    } else {
      entry.guests.delete(conn);
      entry.party.disconnect(guestId, Date.now());
    }
    if (!entry.stage && entry.guests.size === 0) {
      // largada de propósito e sem Convidado: ninguém vai voltar, apaga já
      if (moved && entry.party.toState().guests.length === 0) return this.remove(entry);
      entry.emptySince = Date.now();
    }
    this.sync(entry);
  }

  dispose(): void {
    clearInterval(this.sweeper);
    for (const entry of this.parties.values()) this.clearTimers(entry);
    this.parties.clear();
    this.links.clear();
  }

  private async dispatch(conn: Conn, msg: ClientMessage): Promise<void> {
    switch (msg.type) {
      case 'stage:open':
        return this.openStage(conn, msg.code);
      case 'party:peek': {
        const { party } = this.find(msg.code);
        const { code, name, guests } = party.toState();
        return conn.send({ type: 'party:info', code, name, hasHost: guests.some((g) => g.isHost) });
      }
      case 'guest:join': {
        const entry = this.find(msg.code);
        const { guestId, token } = entry.party.join(msg.name, msg.partyName, Date.now());
        return this.enter(conn, entry, guestId, token);
      }
      case 'guest:resume': {
        const entry = this.find(msg.code);
        const { guestId } = entry.party.resume(msg.token, Date.now());
        for (const [other, id] of entry.guests) {
          if (id !== guestId || other === conn) continue;
          // a aba substituída precisa saber, para não reconectar e disputar o lugar
          other.send({ type: 'guest:replaced' });
          this.evict(entry, other);
        }
        return this.enter(conn, entry, guestId, msg.token);
      }
      case 'song:ended':
      case 'song:error': {
        const entry = this.links.get(conn);
        if (!entry || entry.stage !== conn) throw new PartyError('forbidden');
        const changed =
          msg.type === 'song:ended'
            ? entry.party.finishSong(msg.performanceId)
            : entry.party.failSong(msg.performanceId);
        if (changed) this.sync(entry);
        return;
      }
    }

    // daqui para baixo, só Convidado
    const entry = this.links.get(conn);
    const guestId = entry?.guests.get(conn);
    if (!entry || guestId === undefined) throw new PartyError('forbidden');
    const { party } = entry;

    switch (msg.type) {
      case 'request:set': {
        const videoId = parseVideoId(msg.video);
        const running = entry.lookups.get(guestId);
        if (running) running.next = { conn, videoId };
        if (!videoId) throw new PartyError('video_unavailable');
        if (running) return; // uma consulta por Convidado: esta roda quando a atual acabar
        const lookup: Lookup = {};
        entry.lookups.set(guestId, lookup);
        const result = await this.deps.youtube
          .lookup(videoId)
          .catch(() => ({ ok: false, reason: 'video_unavailable' }) as const);
        entry.lookups.delete(guestId);
        // uma escolha mais nova chegou enquanto esta consulta esperava
        const { next } = lookup;
        if (next) {
          if (next.videoId && this.attached(next.conn, entry, guestId)) {
            await this.handle(next.conn, { type: 'request:set', video: next.videoId });
          }
          return;
        }
        // o Convidado pode ter saído (ou a Festa sumido) durante a consulta
        if (!this.attached(conn, entry, guestId)) return;
        if (!result.ok) throw new PartyError(result.reason);
        party.setRequest(guestId, result.song);
        break;
      }
      case 'request:remove':
        party.removeRequest(guestId, msg.requestId);
        break;
      case 'reaction:send': {
        const reaction = party.react(guestId, msg.emoji);
        entry.stage?.send({ type: 'reaction', ...reaction });
        break;
      }
      case 'performance:skip':
        party.skip(guestId);
        break;
      case 'party:end':
        party.end(guestId);
        break;
    }
    this.sync(entry);
  }

  private attached(conn: Conn, entry: Entry, guestId: string): boolean {
    return this.links.get(conn) === entry && entry.guests.get(conn) === guestId;
  }

  private find(code: string): Entry {
    const entry = this.parties.get(normalizeCode(code));
    if (!entry) throw new PartyError('party_not_found');
    return entry;
  }

  private openStage(conn: Conn, requested: string | undefined): void {
    const entry = requested === undefined ? this.create() : this.find(requested);
    if (entry.stage && entry.stage !== conn) {
      entry.stage.send({ type: 'stage:replaced' });
      this.evict(entry, entry.stage);
    }
    if (entry.stage !== conn) {
      this.disconnect(conn, true); // larga o vínculo anterior, se houver
      entry.stage = conn;
      this.links.set(conn, entry);
      entry.emptySince = null;
    }
    conn.send({ type: 'stage:ready', code: entry.party.code });
    this.sync(entry);
  }

  private enter(conn: Conn, entry: Entry, guestId: string, token: string): void {
    if (entry.guests.get(conn) !== guestId) {
      this.disconnect(conn, true);
      entry.guests.set(conn, guestId);
      this.links.set(conn, entry);
      entry.emptySince = null;
    }
    entry.party.reassignHostIfDue(Date.now());
    conn.send({ type: 'guest:joined', guestId, token });
    this.sync(entry);
  }

  // conexão substituída: sai dos mapas antes de fechar, para o close dela não ter efeito
  private evict(entry: Entry, conn: Conn): void {
    this.links.delete(conn);
    entry.guests.delete(conn);
    if (entry.stage === conn) entry.stage = null;
    conn.close();
  }

  private create(): Entry {
    if (this.parties.size >= MAX_PARTIES) throw new PartyError('server_full');
    let code: string;
    try {
      code = generateCode((c) => this.parties.has(c));
    } catch {
      throw new PartyError('server_full');
    }
    const entry: Entry = {
      party: new Party(code),
      stage: null,
      guests: new Map(),
      lookups: new Map(),
      resultsTimer: undefined,
      hostTimer: undefined,
      emptySince: null,
    };
    this.parties.set(code, entry);
    return entry;
  }

  /** Ajusta os timers ao estado atual e transmite para a Festa toda. */
  private sync(entry: Entry): void {
    const state = entry.party.toState();

    if (state.phase !== 'results') {
      clearTimeout(entry.resultsTimer);
      entry.resultsTimer = undefined;
    } else {
      entry.resultsTimer ??= setTimeout(() => {
        entry.resultsTimer = undefined;
        entry.party.advance();
        this.sync(entry);
      }, RESULTS_MS);
    }

    clearTimeout(entry.hostTimer);
    const since = entry.party.hostDisconnectedAt();
    if (since !== null) {
      const due = since + HOST_GRACE_MS;
      // prazo vencido dispara já; sem ninguém conectado não reagenda até o próximo sync
      entry.hostTimer = setTimeout(
        () => {
          // o setTimeout pode disparar 1 ms antes do relógio
          if (entry.party.reassignHostIfDue(Math.max(Date.now(), due))) this.sync(entry);
        },
        Math.max(0, due - Date.now()),
      );
    }

    const msg: ServerMessage = { type: 'state', state };
    entry.stage?.send(msg);
    for (const conn of entry.guests.keys()) conn.send(msg);
  }

  private sweep(): void {
    for (const entry of this.parties.values()) {
      if (entry.emptySince === null) continue;
      const hasGuests = entry.party.toState().guests.length > 0;
      if (Date.now() - entry.emptySince < (hasGuests ? PARTY_IDLE_MS : EMPTY_PARTY_GRACE_MS)) continue;
      this.remove(entry);
    }
  }

  private remove(entry: Entry): void {
    this.clearTimers(entry);
    this.parties.delete(entry.party.code);
  }

  private clearTimers(entry: Entry): void {
    clearTimeout(entry.resultsTimer);
    clearTimeout(entry.hostTimer);
  }
}

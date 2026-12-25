import { DestroyRef, Injectable, InjectionToken, inject, signal } from '@angular/core';
import type { ClientMessage, ErrorCode, PartyState, ServerMessage } from '@solta-a-voz/shared';
import { Subject } from 'rxjs';

export const WEB_SOCKET = new InjectionToken<typeof WebSocket>('WEB_SOCKET', {
  providedIn: 'root',
  factory: () => WebSocket,
});

// atrasos entre tentativas de reconexão; o último é o teto
const RETRY_MS = [1000, 2000, 5000];
// fora da tela por mais que isto, o socket pode ter morrido sem avisar
const HIDDEN_LIMIT_MS = 30_000;

/** Conexão única com `/ws`: guarda o último estado e reconecta sozinha. */
@Injectable({ providedIn: 'root' })
export class PartySocketService {
  private readonly Socket = inject(WEB_SOCKET);
  private readonly _state = signal<PartyState | null>(null);
  private readonly _connected = signal(false);
  private readonly _lastError = signal<ErrorCode | null>(null);
  private readonly _replaced = signal(false);
  private readonly messages = new Subject<ServerMessage>();

  readonly state = this._state.asReadonly();
  readonly connected = this._connected.asReadonly();
  readonly lastError = this._lastError.asReadonly();
  readonly replaced = this._replaced.asReadonly();
  readonly messages$ = this.messages.asObservable();

  private socket: WebSocket | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  private hello!: () => ClientMessage;
  private hiddenAt = Date.now();

  constructor() {
    const onVisibility = () => {
      if (document.hidden) this.hiddenAt = Date.now();
      else this.wake(Date.now() - this.hiddenAt > HIDDEN_LIMIT_MS);
    };
    const onOnline = () => this.wake(false);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      this.close();
    });
  }

  /** `hello` roda a cada (re)conexão. Chamar de novo troca a conexão anterior. */
  connect(hello: () => ClientMessage): void {
    this.close();
    this.hello = hello;
    this.attempts = 0;
    this._state.set(null);
    this._lastError.set(null);
    this._replaced.set(false);
    this.open();
  }

  /** Sem conexão aberta a mensagem é descartada. */
  send(msg: ClientMessage): void {
    if (this.socket?.readyState === 1) this.socket.send(JSON.stringify(msg));
  }

  close(): void {
    clearTimeout(this.retryTimer);
    const socket = this.socket;
    this.socket = undefined;
    socket?.close();
    this._connected.set(false);
  }

  /** Reconecta já, sem esperar o atraso; `force` troca até um socket que parece aberto. */
  private wake(force: boolean): void {
    // sem socket: nunca conectou ou foi fechado de propósito
    if (!this.socket || this._replaced()) return;
    if (!force && this.socket.readyState === 1) return;
    this.close();
    this.open();
  }

  private open(): void {
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new this.Socket(`${protocol}://${location.host}/ws`);
    this.socket = socket;
    // eventos de um socket já trocado ou fechado são ignorados
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.attempts = 0;
      this._connected.set(true);
      this.send(this.hello());
    };
    socket.onmessage = (event: MessageEvent<string>) => {
      if (this.socket !== socket) return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data) as ServerMessage;
      } catch {
        return; // quadro malformado é ignorado
      }
      this.receive(msg);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this._connected.set(false);
      // Telão ou Convidado substituído não disputa o lugar com o novo
      if (this._replaced()) return;
      const delay = RETRY_MS[Math.min(this.attempts++, RETRY_MS.length - 1)];
      this.retryTimer = setTimeout(() => this.open(), delay);
    };
  }

  private receive(msg: ServerMessage): void {
    this._lastError.set(msg.type === 'error' ? msg.code : null);
    if (msg.type === 'state') this._state.set(msg.state);
    if (msg.type === 'stage:replaced' || msg.type === 'guest:replaced') this._replaced.set(true);
    this.messages.next(msg);
  }
}

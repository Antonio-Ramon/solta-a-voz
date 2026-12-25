import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { ClientMessage, ErrorCode, ServerMessage } from '@solta-a-voz/shared';
import { GuestSessionService } from '../../guest/guest-session.service';
import { errorMessage } from '../../realtime/error-messages';
import { PartySocketService } from '../../realtime/party-socket.service';
import { HostControlsComponent } from './host-controls.component';
import { JoinData, JoinFormComponent } from './join-form.component';
import { PodiumComponent } from './podium.component';
import { QueueListComponent } from './queue-list.component';
import { ReactionPadComponent } from './reaction-pad.component';
import { SearchPanelComponent } from './search-panel.component';

@Component({
  selector: 'app-party-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    HostControlsComponent,
    JoinFormComponent,
    PodiumComponent,
    QueueListComponent,
    ReactionPadComponent,
    SearchPanelComponent,
  ],
  styleUrl: './party.page.less',
  template: `
    <main>
      <div aria-live="polite">
        @if (!socket.connected() && !socket.replaced() && !gone() && !ended()) {
          <p class="banner">Reconectando…</p>
        }
        @if (error(); as code) {
          <p class="error">{{ message(code) }}</p>
        }
      </div>

      @if (socket.replaced()) {
        <p role="alert">Esta festa foi aberta em outra aba ou aparelho.</p>
        <button class="btn-secondary" type="button" (click)="connect()">Usar aqui</button>
      } @else if (gone()) {
        <a class="btn-secondary" routerLink="/">Ir para a tela inicial</a>
      } @else if (me() && party(); as state) {
        <h1>{{ state.name }}</h1>
        @if (ended()) {
          <p>A festa acabou. Obrigado por cantar!</p>
          <app-podium [ranking]="state.ranking" />
          <a class="btn-secondary" routerLink="/">Ir para a tela inicial</a>
        } @else {
          <section class="card" aria-live="polite">
            @if (state.performance; as performance) {
              <h2>Cantor: {{ singerName() }}</h2>
              <p>{{ performance.song.title }}</p>
              @if (performance.score !== null) {
                <p class="score">Nota {{ performance.score }}</p>
              }
            } @else {
              <h2>Ninguém cantando</h2>
              <p>Faça um Pedido!</p>
            }
          </section>

          @if (myRequest(); as request) {
            <section class="card" aria-live="polite">
              <h2>Seu Pedido</h2>
              <p>{{ request.song.title }}</p>
              <button class="btn-secondary" type="button" (click)="search.focus()">Trocar</button>
              <button class="btn-secondary" type="button" (click)="remove(request.id)">
                Remover
              </button>
            </section>
          }

          @if (state.phase === 'playing' && state.performance?.guestId !== me()!.id) {
            <app-reaction-pad
              [reactionsLeft]="me()!.reactionsLeft"
              (react)="send({ type: 'reaction:send', emoji: $event })"
            />
          }

          <app-search-panel
            #search
            [chosenVideoId]="myRequest()?.song?.videoId"
            [acceptedKey]="acceptedKey()"
            (searched)="error.set(null)"
            (pick)="send({ type: 'request:set', video: $event })"
          />

          <app-queue-list
            [queue]="state.queue"
            [guests]="state.guests"
            [myId]="me()!.id"
            [isHost]="me()!.isHost"
            (remove)="remove($event)"
          />

          @if (me()!.isHost) {
            <app-host-controls
              [canSkip]="state.phase !== 'idle'"
              (skip)="send({ type: 'performance:skip' })"
              (end)="send({ type: 'party:end' })"
            />
          }
        }
      } @else if (info(); as info) {
        <h1>{{ info.name ?? 'Nova festa' }}</h1>
        <app-join-form
          [needsPartyName]="!info.hasHost"
          [disabled]="joining() || !socket.connected()"
          (join)="join($event)"
        />
      } @else {
        <p>Carregando…</p>
      }
    </main>
  `,
})
export class PartyPage {
  protected readonly socket = inject(PartySocketService);
  private readonly sessions = inject(GuestSessionService);
  private readonly code = (inject(ActivatedRoute).snapshot.paramMap.get('code') ?? '')
    .trim()
    .toUpperCase();
  // sessão desta festa: decide o hello de cada (re)conexão
  private session = this.savedSession();
  private joinName = this.session?.name ?? '';

  protected readonly error = signal<ErrorCode | null>(null);
  protected readonly gone = signal(false);
  protected readonly joining = signal(false);
  protected readonly info = signal<Extract<ServerMessage, { type: 'party:info' }> | null>(null);
  private readonly myId = signal<string | null>(null);

  protected readonly party = this.socket.state;
  protected readonly ended = computed(() => this.party()?.phase === 'ended');
  protected readonly me = computed(() => this.party()?.guests.find((g) => g.id === this.myId()));
  protected readonly myRequest = computed(() =>
    this.party()?.queue.find((r) => r.guestId === this.myId()),
  );
  /** Muda quando o servidor aceita um Pedido meu (na Fila ou já em Apresentação). */
  protected readonly acceptedKey = computed(() => {
    const performance = this.party()?.performance;
    const mine =
      this.myRequest() ?? (performance?.guestId === this.myId() ? performance : undefined);
    return mine && `${mine.id}:${mine.song.videoId}`;
  });
  protected readonly singerName = computed(() => {
    const singerId = this.party()?.performance?.guestId;
    return this.party()?.guests.find((g) => g.id === singerId)?.name;
  });
  protected readonly message = errorMessage;

  constructor() {
    this.socket.messages$.pipe(takeUntilDestroyed()).subscribe((msg) => this.receive(msg));
    this.connect();
    inject(DestroyRef).onDestroy(() => this.socket.close());
  }

  /** Também usado por "Usar aqui": retoma a sessão salva e substitui a outra conexão. */
  protected connect(): void {
    // o formulário de entrada antigo não pode piscar enquanto o estado não chega
    this.info.set(null);
    this.error.set(null);
    this.socket.connect(() => this.hello());
  }

  protected join({ name, partyName }: JoinData): void {
    this.joinName = name;
    this.joining.set(true);
    this.send({ type: 'guest:join', code: this.code, name, partyName });
  }

  protected remove(requestId: string): void {
    this.send({ type: 'request:remove', requestId });
  }

  /** Toda ação do Convidado passa por aqui e limpa o erro anterior. */
  protected send(msg: ClientMessage): void {
    this.error.set(null);
    this.socket.send(msg);
  }

  private hello(): ClientMessage {
    return this.session
      ? { type: 'guest:resume', code: this.code, token: this.session.token }
      : { type: 'party:peek', code: this.code };
  }

  private savedSession() {
    const session = this.sessions.load();
    return session?.code === this.code ? session : null;
  }

  private forget(): void {
    this.session = null;
    this.sessions.clear();
  }

  private receive(msg: ServerMessage): void {
    switch (msg.type) {
      case 'party:info':
        this.info.set(msg);
        this.joining.set(false);
        break;
      case 'guest:joined':
        this.session = { code: this.code, name: this.joinName, token: msg.token };
        this.sessions.save(this.session);
        this.myId.set(msg.guestId);
        this.error.set(null);
        this.joining.set(false);
        break;
      case 'guest:replaced':
        this.error.set(null);
        break;
      case 'state':
        // encerrada: o Pódio fica na tela e não há mais o que reconectar
        if (msg.state.phase === 'ended' && this.myId()) {
          this.forget();
          this.socket.close();
        }
        break;
      case 'error':
        this.error.set(msg.code);
        this.joining.set(false);
        if (msg.code === 'guest_not_found') {
          this.forget();
          this.myId.set(null);
          this.socket.send({ type: 'party:peek', code: this.code });
        } else if (msg.code === 'party_not_found' || msg.code === 'party_ended') {
          // ex.: o servidor reiniciou; o estado antigo não vale mais
          if (this.session) this.forget();
          this.gone.set(true);
          this.socket.close();
        }
        break;
    }
  }
}

import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { ClientMessage, ErrorCode, ServerMessage } from '@solta-a-voz/shared';
import { errorMessage } from '../../realtime/error-messages';
import { PartySocketService } from '../../realtime/party-socket.service';
import { PodiumComponent } from '../party/podium.component';
import { ConfettiComponent } from './confetti.component';
import { QrCodeComponent } from './qr-code.component';
import { ReactionLayerComponent } from './reaction-layer.component';
import { ResultsCardComponent } from './results-card.component';
import { StageSidebarComponent } from './stage-sidebar.component';
import { YoutubePlayerComponent } from './youtube-player.component';

const COUNTDOWN_MS = 5000;
const START_TIMEOUT_MS = 15000;
const RETRY_MS = 5000;
const ERROR_BANNER_MS = 4000;

@Component({
  selector: 'app-stage-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    ConfettiComponent,
    PodiumComponent,
    QrCodeComponent,
    ReactionLayerComponent,
    ResultsCardComponent,
    StageSidebarComponent,
    YoutubePlayerComponent,
  ],
  styleUrl: './stage.page.less',
  template: `
    <main>
      @if (opened() && socket.replaced()) {
        <p class="notice" role="alert">O Telão foi aberto em outro lugar.</p>
      } @else if (gone(); as error) {
        <p class="notice" role="alert">{{ message(error) }}</p>
        <a class="btn-secondary" routerLink="/">Ir para a tela inicial</a>
      } @else if (!opened()) {
        <h1>Solta a Voz</h1>
        <button class="btn-primary" type="button" (click)="open()">
          {{ creating ? 'Abrir a festa no Telão' : 'Retomar a festa' }}
        </button>
      } @else if (party(); as state) {
        <div class="banners" aria-live="polite">
          @if (!socket.connected() && state.phase !== 'ended') {
            <p class="banner">Reconectando…</p>
          }
          @if (skipping()) {
            <p class="banner error">Esse vídeo não pôde ser reproduzido. Pulando…</p>
          }
        </div>

        @switch (state.phase) {
          @case ('idle') {
            <h1>{{ state.name ?? 'Solta a Voz' }}</h1>
            <div class="idle">
              <section class="join">
                <app-qr-code [url]="joinUrl()" [size]="360" />
                <p>Código da festa</p>
                <p class="code">{{ state.code }}</p>
                <p>{{ joinUrl() }}</p>
              </section>
              <div class="side">
                <section class="card">
                  <h2>Fila</h2>
                  <p>A Fila está vazia. Escaneie o QR Code e faça um Pedido!</p>
                </section>
                <section class="card">
                  <h2>Ranking</h2>
                  <ol>
                    @for (entry of state.ranking.slice(0, 5); track entry.guestId) {
                      <li>
                        <strong>{{ entry.name }}</strong>
                        <span>Nota {{ entry.bestScore }}</span>
                      </li>
                    } @empty {
                      <li>Ninguém recebeu Nota ainda.</li>
                    }
                  </ol>
                </section>
              </div>
            </div>
          }
          @case ('playing') {
            <div class="playing">
              <section class="video">
                @if (notice(); as notice) {
                  <div class="player-notice" role="alert">
                    <p>
                      {{
                        notice === 'click'
                          ? 'Clique no vídeo para começar'
                          : 'Sem conexão com o YouTube. Tentando de novo…'
                      }}
                    </p>
                    <p class="hint">O Anfitrião também pode pular pelo celular.</p>
                  </div>
                }
                @if (step() === 'player') {
                  <app-youtube-player
                    [videoId]="state.performance!.song.videoId"
                    [playToken]="performanceKey() + ':' + attempt()"
                    (ready)="onReady()"
                    (started)="stopWaiting()"
                    (blocked)="askForClick()"
                    (ended)="report('song:ended')"
                    (failed)="fail()"
                    (unavailable)="retryLater()"
                  />
                } @else if (step() === 'countdown') {
                  <div class="countdown">
                    <h1>Prepare-se, {{ singer() }}!</h1>
                    <p>{{ state.performance!.song.title }}</p>
                    <div class="progress" aria-hidden="true"></div>
                  </div>
                }
              </section>
              <app-stage-sidebar
                [url]="joinUrl()"
                [code]="state.code"
                [singer]="singer()"
                [next]="next()"
              />
            </div>
          }
          @case ('results') {
            <app-results-card
              [singer]="singer()"
              [title]="state.performance!.song.title"
              [score]="state.performance!.score ?? 0"
            />
            @if ((state.performance!.score ?? 0) > 0) {
              <app-confetti />
            }
          }
          @case ('ended') {
            <h1>A festa acabou. Obrigado por cantar!</h1>
            <app-podium [ranking]="state.ranking" />
            <a class="btn-secondary" routerLink="/">Ir para a tela inicial</a>
          }
        }

        <app-reaction-layer />
      } @else {
        <p class="notice">Abrindo a festa…</p>
      }
    </main>
  `,
})
export class StagePage {
  protected readonly socket = inject(PartySocketService);
  private readonly location = inject(Location);
  // "nova" cria a Festa; NOVA não é um código possível (não há O no alfabeto)
  private code = (inject(ActivatedRoute).snapshot.paramMap.get('code') ?? '').trim().toUpperCase();
  protected readonly creating = this.code === 'NOVA';

  protected readonly opened = signal(false);
  protected readonly gone = signal<ErrorCode | null>(null);
  protected readonly skipping = signal(false);
  protected readonly step = signal<'countdown' | 'player' | 'done'>('countdown');
  /** Aviso acima do player: falta um clique ou o YouTube não respondeu. */
  protected readonly notice = signal<'click' | 'offline' | null>(null);
  // muda a cada nova tentativa de carregar o YouTube
  protected readonly attempt = signal(0);

  protected readonly party = this.socket.state;
  protected readonly joinUrl = computed(
    () => `${window.location.origin}/festa/${this.party()?.code}`,
  );
  protected readonly singer = computed(() => this.name(this.party()?.performance?.guestId));
  protected readonly next = computed(() =>
    (this.party()?.queue ?? []).slice(0, 3).map((request) => ({
      id: request.id,
      name: this.name(request.guestId),
      title: request.song.title,
    })),
  );
  // não muda numa reconexão: a música segue de onde está
  protected readonly performanceKey = computed(() => {
    const state = this.party();
    if (this.socket.replaced() || this.gone() || state?.phase !== 'playing') return null;
    return state.performance!.id;
  });
  protected readonly message = errorMessage;
  private readonly reactions = viewChild(ReactionLayerComponent);
  // muda quando troca a Apresentação ou quando a fase deixa de ser `playing`
  private readonly reactingTo = computed(() => {
    const state = this.party();
    return state?.phase === 'playing' ? state.performance?.id : undefined;
  });

  private playerReady = false;
  private performanceId = '';
  // último aviso enviado; pode ter se perdido numa queda da conexão
  private lastReport: Extract<ClientMessage, { performanceId: string }> | undefined;
  private startTimer: ReturnType<typeof setTimeout> | undefined;
  private bannerTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.socket.messages$.pipe(takeUntilDestroyed()).subscribe((msg) => this.receive(msg));
    effect(() => {
      this.reactingTo();
      untracked(() => this.reactions()?.clear());
    });
    // veio do clique na tela inicial: abre sem pedir outro
    if ((this.location.getState() as { opened?: boolean } | null)?.opened) {
      // apaga a marca, que sobreviveria a um reload
      this.location.replaceState(this.location.path());
      this.open();
    }
    effect((onCleanup) => {
      const performanceId = this.performanceKey();
      if (!performanceId) return;
      this.performanceId = performanceId;
      this.step.set('countdown');
      this.notice.set(null);
      const countdown = setTimeout(() => {
        this.step.set('player');
        this.waitForStart();
      }, COUNTDOWN_MS);
      onCleanup(() => {
        clearTimeout(countdown);
        clearTimeout(this.startTimer);
      });
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.bannerTimer);
      this.socket.close();
    });
  }

  /** O clique libera som automático e tela cheia no navegador. */
  protected open(): void {
    document.documentElement.requestFullscreen?.()?.catch(() => {});
    this.opened.set(true);
    this.socket.connect(() => this.hello());
  }

  /** Prazo de um player recém-criado. */
  private waitForStart(ready = false): void {
    this.playerReady = ready;
    clearTimeout(this.startTimer);
    // carregou e está parado: falta um clique; nem carregou: o YouTube não respondeu
    this.startTimer = setTimeout(
      () => (this.playerReady ? this.askForClick() : this.retryLater()),
      START_TIMEOUT_MS,
    );
  }

  protected onReady(): void {
    this.playerReady = true;
    if (this.notice() !== 'offline') return;
    // o YouTube voltou: o prazo para começar conta a partir daqui
    this.notice.set(null);
    this.waitForStart(true);
  }

  protected stopWaiting(): void {
    clearTimeout(this.startTimer);
    this.notice.set(null);
  }

  protected askForClick(): void {
    if (this.step() !== 'player') return;
    clearTimeout(this.startTimer);
    this.notice.set('click');
  }

  /** YouTube fora do ar não é culpa do vídeo: mantém a Apresentação e insiste. */
  protected retryLater(): void {
    if (this.step() !== 'player') return;
    clearTimeout(this.startTimer);
    this.notice.set('offline');
    this.startTimer = setTimeout(() => {
      this.attempt.update((n) => n + 1);
      this.waitForStart();
    }, RETRY_MS);
  }

  /** No máximo um aviso por Apresentação: depois dele o player sai da tela. */
  protected report(type: 'song:ended' | 'song:error'): void {
    if (this.step() !== 'player') return;
    this.step.set('done');
    this.stopWaiting();
    const report = { type, performanceId: this.performanceId };
    this.lastReport = report;
    this.socket.send(report);
  }

  protected fail(): void {
    if (this.step() !== 'player') return;
    this.report('song:error');
    this.skipping.set(true);
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => this.skipping.set(false), ERROR_BANNER_MS);
  }

  private hello(): ClientMessage {
    return this.code === 'NOVA' ? { type: 'stage:open' } : { type: 'stage:open', code: this.code };
  }

  private name(guestId: string | undefined): string {
    return this.party()?.guests.find((g) => g.id === guestId)?.name ?? '';
  }

  private receive(msg: ServerMessage): void {
    switch (msg.type) {
      case 'reaction':
        if (this.party()?.phase === 'playing') this.reactions()?.add(msg);
        break;
      case 'stage:ready':
        this.code = msg.code;
        // troca a URL sem passar pelo router: o componente continua o mesmo
        this.location.replaceState(`/tv/${msg.code}`);
        // o servidor ignora o aviso repetido ou de outra Apresentação
        if (this.lastReport && this.lastReport.performanceId === this.performanceKey()) {
          this.socket.send(this.lastReport);
        }
        break;
      case 'state':
        // encerrada: o Pódio fica na tela e não há mais o que reconectar
        if (msg.state.phase === 'ended') this.socket.close();
        break;
      case 'error':
        if (
          msg.code === 'party_not_found' ||
          msg.code === 'party_ended' ||
          msg.code === 'server_full'
        ) {
          this.gone.set(msg.code);
          this.socket.close();
        }
        break;
    }
  }
}

import { Component, input, output } from '@angular/core';
import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import type { ClientMessage, PartyState, ServerMessage } from '@solta-a-voz/shared';
import { WEB_SOCKET } from '../../realtime/party-socket.service';
import { ConfettiComponent } from './confetti.component';
import { RENDERER_FACTORY } from './overlay';
import { QrCodeComponent } from './qr-code.component';
import { StagePage } from './stage.page';
import { YoutubePlayerComponent } from './youtube-player.component';

class FakeSocket {
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: ClientMessage[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  constructor() {
    FakeSocket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.drop();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(msg: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop() {
    this.readyState = 3;
    this.onclose?.();
  }
}

@Component({ selector: 'app-youtube-player', template: '' })
class FakePlayer {
  readonly videoId = input.required<string>();
  readonly playToken = input.required<string>();
  readonly ready = output<void>();
  readonly started = output<void>();
  readonly blocked = output<void>();
  readonly ended = output<void>();
  readonly failed = output<void>();
  readonly unavailable = output<void>();
}

const song = { videoId: 'v1', title: 'Evidências', channel: 'Canal' };
const state = (extra: Partial<PartyState> = {}): PartyState => ({
  code: 'AB2C',
  name: 'Niver',
  phase: 'idle',
  guests: [
    { id: 'g1', name: 'Ana', connected: true, isHost: true, bestScore: 3, reactionsLeft: 5 },
  ],
  queue: [],
  performance: null,
  ranking: [{ guestId: 'g1', name: 'Ana', bestScore: 3 }],
  ...extra,
});
const playing = (id = 'p1') =>
  state({ phase: 'playing', performance: { id, guestId: 'g1', song, score: null } });

describe('StagePage', () => {
  let fixture: ComponentFixture<StagePage>;

  const socket = () => FakeSocket.instances.at(-1)!;
  const text = () => (fixture.nativeElement as HTMLElement).textContent!;
  const player = (): FakePlayer | undefined =>
    fixture.debugElement.query(By.directive(FakePlayer))?.componentInstance;
  const click = () => {
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    fixture.detectChanges();
  };
  const receive = (msg: ServerMessage) => {
    socket().receive(msg);
    fixture.detectChanges();
  };
  const wait = (ms: number) => {
    vi.advanceTimersByTime(ms);
    fixture.detectChanges();
  };

  function create(code: string, historyState?: object) {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { paramMap: convertToParamMap({ code }) } },
    });
    // o TestBed troca o histórico do navegador por um falso
    TestBed.inject(Location).replaceState(`/tv/${code}`, '', historyState);
    fixture = TestBed.createComponent(StagePage);
    fixture.detectChanges();
  }

  /** Abre o Telão e entrega o primeiro estado. */
  function open(first: PartyState) {
    create('AB2C');
    click();
    socket().open();
    receive({ type: 'stage:ready', code: 'AB2C' });
    receive({ type: 'state', state: first });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.instances = [];
    // jsdom não implementa canvas
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: WEB_SOCKET, useValue: FakeSocket },
        { provide: RENDERER_FACTORY, useValue: () => null },
      ],
    });
    TestBed.overrideComponent(StagePage, {
      remove: { imports: [YoutubePlayerComponent] },
      add: { imports: [FakePlayer] },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('em /tv/nova cria a Festa e troca a URL; reconexão usa o código', () => {
    create('nova');
    const replace = vi.spyOn(TestBed.inject(Location), 'replaceState');
    expect(text()).toContain('Abrir a festa no Telão');
    click();
    socket().open();
    expect(socket().sent).toEqual([{ type: 'stage:open' }]);
    receive({ type: 'stage:ready', code: 'XY23' });
    expect(replace).toHaveBeenCalledWith('/tv/XY23');
    socket().drop();
    wait(1000);
    socket().open();
    expect(socket().sent).toEqual([{ type: 'stage:open', code: 'XY23' }]);
  });

  it('em /tv/{code} só envia depois do clique em "Retomar a festa"', () => {
    create(' ab2c ');
    expect(text()).toContain('Retomar a festa');
    expect(FakeSocket.instances).toHaveLength(0);
    click();
    socket().open();
    expect(socket().sent).toEqual([{ type: 'stage:open', code: 'AB2C' }]);
  });

  it('com a marca do clique na tela inicial abre sozinho, sem botão', () => {
    create('nova', { opened: true });
    const location = TestBed.inject(Location);
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).toBeNull();
    // consumida na hora: um reload não repete a abertura
    expect(location.getState()).toBeNull();
    socket().open();
    expect(socket().sent).toEqual([{ type: 'stage:open' }]);
    receive({ type: 'stage:ready', code: 'XY23' });
    expect(location.path()).toBe('/tv/XY23');
    expect(location.getState()).toBeNull();
  });

  it('parado: QR Code, código, Ranking e convite, sem player', () => {
    open(state());
    const qr = fixture.debugElement.query(By.directive(QrCodeComponent)).componentInstance;
    expect(qr.url()).toBe(`${location.origin}/festa/AB2C`);
    expect(text()).toContain('AB2C');
    expect(text()).toContain('Ranking');
    expect(text()).toContain('Nota 3');
    expect(text()).toContain('A Fila está vazia');
    expect(player()).toBeUndefined();
  });

  it('conta 5 s antes do player e envia song:ended uma vez', () => {
    open(playing());
    expect(text()).toContain('Prepare-se, Ana!');
    wait(4999);
    expect(player()).toBeUndefined();
    wait(1);
    const fake = player()!;
    expect(fake.videoId()).toBe('v1');
    socket().sent = [];
    fake.started.emit();
    wait(20000);
    fake.ended.emit();
    fake.failed.emit();
    expect(socket().sent).toEqual([{ type: 'song:ended', performanceId: 'p1' }]);
  });

  it('failed envia song:error e mostra a faixa por 4 s', () => {
    open(playing());
    wait(5000);
    socket().sent = [];
    player()!.failed.emit();
    fixture.detectChanges();
    expect(socket().sent).toEqual([{ type: 'song:error', performanceId: 'p1' }]);
    expect(text()).toContain('Esse vídeo não pôde ser reproduzido. Pulando…');
    wait(4000);
    expect(text()).not.toContain('Pulando');
  });

  const NOTICE = 'Clique no vídeo para começar';

  /** Monta o player da Apresentação em andamento e esquece o que já foi enviado. */
  function mountPlayer() {
    open(playing());
    wait(5000);
    socket().sent = [];
    return player()!;
  }

  const OFFLINE = 'Sem conexão com o YouTube. Tentando de novo…';

  it('player que nunca fica pronto em 15 s avisa e tenta de novo, sem pular', () => {
    const fake = mountPlayer();
    const token = fake.playToken();
    wait(14999);
    expect(text()).not.toContain(OFFLINE);
    wait(1);
    expect(text()).toContain(OFFLINE);
    expect(text()).toContain('O Anfitrião também pode pular pelo celular.');
    expect(text()).not.toContain('Pulando');
    wait(5000);
    expect(fake.playToken()).not.toBe(token);
    expect(socket().sent).toEqual([]);
  });

  it('YouTube fora do ar: tenta a cada 5 s, não envia nada e mantém a Apresentação', () => {
    const fake = mountPlayer();
    const tokens = new Set([fake.playToken()]);
    for (let attempt = 1; attempt <= 4; attempt++) {
      fake.unavailable.emit();
      fixture.detectChanges();
      expect(text()).toContain(OFFLINE);
      wait(4999);
      expect(tokens).toContain(fake.playToken());
      wait(1);
      tokens.add(fake.playToken());
      expect(tokens.size).toBe(attempt + 1);
      expect(text()).toContain(OFFLINE);
    }
    expect(text()).not.toContain('Pulando');
    expect(socket().sent).toEqual([]);
  });

  it('YouTube de volta: tira o aviso e conta 15 s a partir daí', () => {
    const fake = mountPlayer();
    fake.unavailable.emit();
    wait(5000);
    wait(10000);
    fake.ready.emit();
    fixture.detectChanges();
    const token = fake.playToken();
    expect(text()).not.toContain(OFFLINE);
    expect(player()).toBe(fake);
    wait(14999);
    expect(text()).not.toContain(NOTICE);
    wait(1);
    expect(text()).toContain(NOTICE);
    wait(20000);
    expect(fake.playToken()).toBe(token);
    expect(socket().sent).toEqual([]);
  });

  it('pronto com atraso, já com o aviso na tela, cancela a nova tentativa', () => {
    const fake = mountPlayer();
    wait(15000);
    const token = fake.playToken();
    fake.ready.emit();
    fake.started.emit();
    wait(30000);
    expect(fake.playToken()).toBe(token);
    expect(text()).not.toContain(OFFLINE);
    expect(text()).not.toContain(NOTICE);
  });

  it('trocar de Apresentação ou sair de playing encerra as tentativas', () => {
    mountPlayer().unavailable.emit();
    receive({ type: 'state', state: playing('p2') });
    expect(text()).not.toContain(OFFLINE);
    wait(5000);
    const second = player()!;
    const token = second.playToken();
    wait(14000);
    expect(second.playToken()).toBe(token);
    second.unavailable.emit();
    receive({ type: 'state', state: state() });
    wait(30000);
    expect(player()).toBeUndefined();
    expect(text()).not.toContain(OFFLINE);
    expect(socket().sent).toEqual([]);
  });

  it('sair da página encerra as tentativas', () => {
    const fake = mountPlayer();
    fake.unavailable.emit();
    fixture.detectChanges();
    fixture.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('player pronto mas parado aos 15 s pede o clique, sem pular', () => {
    const fake = mountPlayer();
    fake.ready.emit();
    wait(20000);
    expect(text()).toContain(NOTICE);
    expect(text()).not.toContain('Pulando');
    expect(socket().sent).toEqual([]);
    fake.started.emit();
    fixture.detectChanges();
    expect(text()).not.toContain(NOTICE);
  });

  it('autoplay bloqueado pede o clique e cancela o prazo', () => {
    const fake = mountPlayer();
    fake.blocked.emit();
    wait(20000);
    expect(text()).toContain(NOTICE);
    expect(text()).toContain('O Anfitrião também pode pular pelo celular.');
    expect(socket().sent).toEqual([]);
    fake.started.emit();
    fixture.detectChanges();
    expect(text()).not.toContain(NOTICE);
    expect(player()).toBe(fake);
  });

  it('erro real depois do aviso ainda envia song:error e tira o aviso', () => {
    const fake = mountPlayer();
    fake.blocked.emit();
    fake.failed.emit();
    fixture.detectChanges();
    expect(socket().sent).toEqual([{ type: 'song:error', performanceId: 'p1' }]);
    expect(text()).not.toContain(NOTICE);
  });

  it('blocked atrasado, depois do erro, não mostra o aviso', () => {
    const fake = mountPlayer();
    fake.failed.emit();
    fake.blocked.emit();
    fixture.detectChanges();
    expect(text()).not.toContain(NOTICE);
  });

  it('outro state da mesma Apresentação não reinicia a contagem nem o player', () => {
    const changed = { ...playing(), guests: [] };
    open(playing());
    wait(3000);
    receive({ type: 'state', state: changed });
    wait(2000);
    const fake = player();
    expect(fake).toBeDefined();
    receive({ type: 'state', state: playing() });
    expect(player()).toBe(fake);
  });

  it('p1 para p2 direto destrói o player e conta de novo', () => {
    mountPlayer();
    receive({ type: 'state', state: playing('p2') });
    expect(player()).toBeUndefined();
    expect(text()).toContain('Prepare-se');
    wait(5000);
    expect(player()!.playToken()).toContain('p2');
  });

  it('sair de playing durante a contagem não monta player', () => {
    open(playing());
    wait(3000);
    receive({ type: 'state', state: state() });
    wait(10000);
    expect(player()).toBeUndefined();
  });

  it('sair de playing desmonta o player e cancela o prazo', () => {
    open(playing());
    wait(5000);
    socket().sent = [];
    receive({ type: 'state', state: state() });
    wait(20000);
    expect(player()).toBeUndefined();
    expect(socket().sent).toEqual([]);
  });

  const HELLO: ClientMessage = { type: 'stage:open', code: 'AB2C' };

  /** Cai, volta em 1 s e recebe o estado atual. */
  function reconnect(current: PartyState) {
    socket().drop();
    wait(1000);
    socket().open();
    receive({ type: 'stage:ready', code: 'AB2C' });
    receive({ type: 'state', state: current });
  }

  it('reconexão durante a contagem não a recomeça', () => {
    open(playing());
    wait(3000);
    reconnect(playing());
    expect(text()).toContain('Prepare-se, Ana!');
    wait(999);
    expect(player()).toBeUndefined();
    wait(1);
    expect(player()).toBeDefined();
    expect(socket().sent).toEqual([HELLO]);
  });

  it('reconexão no meio da música mantém o mesmo player e não envia nada', () => {
    const fake = mountPlayer();
    const token = fake.playToken();
    fake.ready.emit();
    fake.started.emit();
    reconnect(playing());
    expect(player()).toBe(fake);
    expect(fake.playToken()).toBe(token);
    expect(text()).not.toContain('Prepare-se');
    expect(socket().sent).toEqual([HELLO]);
  });

  it('song:ended perdido na queda é reenviado uma vez a cada stage:ready', () => {
    const fake = mountPlayer();
    socket().drop();
    fake.ended.emit();
    wait(1000);
    socket().open();
    receive({ type: 'stage:ready', code: 'AB2C' });
    const ended = { type: 'song:ended', performanceId: 'p1' };
    expect(socket().sent).toEqual([HELLO, ended]);
    receive({ type: 'state', state: playing() });
    expect(player()).toBeUndefined();
    reconnect(playing());
    expect(socket().sent).toEqual([HELLO, ended]);
    // o servidor aceitou: não há mais o que reenviar
    receive({
      type: 'state',
      state: state({ phase: 'results', performance: { id: 'p1', guestId: 'g1', song, score: 0 } }),
    });
    reconnect(playing('p2'));
    reconnect(playing('p2'));
    expect(socket().sent).toEqual([HELLO]);
  });

  it('song:error perdido na queda também é reenviado', () => {
    const fake = mountPlayer();
    socket().drop();
    fake.failed.emit();
    reconnect(playing());
    expect(socket().sent).toEqual([HELLO, { type: 'song:error', performanceId: 'p1' }]);
  });

  it('reconexão que encontra outra Apresentação destrói o player e conta de novo', () => {
    const fake = mountPlayer();
    reconnect(playing('p2'));
    expect(player()).toBeUndefined();
    expect(text()).toContain('Prepare-se, Ana!');
    wait(5000);
    expect(player()).toBeDefined();
    expect(player()).not.toBe(fake);
  });

  it('mostra o resultado e depois o Pódio', () => {
    open(state({ phase: 'results', performance: { id: 'p1', guestId: 'g1', song, score: -2 } }));
    expect(text()).toContain('Ana');
    expect(text()).toContain('Nota -2');
    receive({ type: 'state', state: state({ phase: 'ended' }) });
    expect(text()).toContain('Pódio');
    expect(socket().readyState).toBe(3);
  });

  it('substituído: avisa e desmonta o player', () => {
    open(playing());
    wait(5000);
    receive({ type: 'stage:replaced' });
    expect(text()).toContain('O Telão foi aberto em outro lugar.');
    expect(player()).toBeUndefined();
  });

  it('voltar a um Telão substituído mostra o botão de novo', () => {
    open(state());
    receive({ type: 'stage:replaced' });
    fixture.destroy();
    fixture = TestBed.createComponent(StagePage);
    fixture.detectChanges();
    expect(text()).toContain('Retomar a festa');
    expect(text()).not.toContain('outro lugar');
  });

  it('Festa sumida: avisa, oferece a tela inicial e não mostra o estado antigo', () => {
    open(state());
    receive({ type: 'error', code: 'party_not_found' });
    expect((fixture.nativeElement as HTMLElement).querySelector('a[href="/"]')).not.toBeNull();
    expect(text()).not.toContain('Ranking');
  });

  it('servidor cheio ao abrir: avisa, oferece a tela inicial e não insiste', () => {
    create('nova', { opened: true });
    socket().open();
    receive({ type: 'error', code: 'server_full' });
    expect(text()).toContain('Há festas demais abertas agora. Tente de novo em alguns minutos.');
    expect((fixture.nativeElement as HTMLElement).querySelector('a[href="/"]')).not.toBeNull();
    expect(text()).not.toContain('Abrindo a festa…');
    expect(socket().readyState).toBe(3);
    wait(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  const clap: ServerMessage = {
    type: 'reaction',
    guestName: 'Bia',
    emoji: '👏',
    positive: true,
  };

  it('mostra Reações só em playing e limpa ao mudar de Apresentação ou de fase', () => {
    open(state());
    receive(clap);
    expect(text()).not.toContain('Bia');
    receive({ type: 'state', state: playing() });
    receive(clap);
    expect(text()).toContain('👏 Bia');
    receive({ type: 'state', state: playing() });
    expect(text()).toContain('👏 Bia');
    receive({ type: 'state', state: playing('p2') });
    expect(text()).not.toContain('Bia');
    receive(clap);
    receive({ type: 'state', state: state() });
    expect(text()).not.toContain('Bia');
  });

  it('confete só no resultado com Nota maior que zero', () => {
    const confetti = () => fixture.debugElement.query(By.directive(ConfettiComponent));
    const results = (score: number) =>
      state({ phase: 'results', performance: { id: 'p1', guestId: 'g1', song, score } });
    open(results(0));
    expect(confetti()).toBeNull();
    receive({ type: 'state', state: results(-1) });
    expect(confetti()).toBeNull();
    receive({ type: 'state', state: results(2) });
    expect(confetti()).not.toBeNull();
    receive({ type: 'state', state: state() });
    expect(confetti()).toBeNull();
  });

  it('fecha a conexão ao sair', () => {
    open(state());
    fixture.destroy();
    expect(socket().readyState).toBe(3);
  });
});

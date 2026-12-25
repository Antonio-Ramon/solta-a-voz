import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import type {
  ClientMessage,
  GuestView,
  PartyState,
  SearchResult,
  ServerMessage,
} from '@solta-a-voz/shared';
import { WEB_SOCKET } from '../../realtime/party-socket.service';
import { PartyPage } from './party.page';
import { SearchService } from './search.service';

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

const KEY = 'solta-a-voz.session';
const guest = (id: string, name: string, extra: Partial<GuestView> = {}): GuestView => ({
  id,
  name,
  connected: true,
  isHost: false,
  bestScore: null,
  reactionsLeft: 5,
  ...extra,
});
const song = { videoId: 'v1', title: 'Evidências', channel: 'Canal' };
const state = (extra: Partial<PartyState> = {}): PartyState => ({
  code: 'AB2C',
  name: 'Niver',
  phase: 'idle',
  guests: [guest('g1', 'Ana', { isHost: true }), guest('g2', 'Bia')],
  queue: [],
  performance: null,
  ranking: [],
  ...extra,
});
const playing = (singer: string, extra: Partial<PartyState> = {}) =>
  state({
    phase: 'playing',
    performance: { id: 'p1', guestId: singer, song, score: null },
    ...extra,
  });

describe('PartyPage', () => {
  let fixture: ComponentFixture<PartyPage>;
  let socket: FakeSocket;
  const search = vi.fn<(q: string) => Promise<SearchResult[]>>();

  function create(session?: object) {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    fixture = TestBed.createComponent(PartyPage);
    fixture.detectChanges();
    socket = FakeSocket.instances.at(-1)!;
    socket.open();
    fixture.detectChanges();
  }
  function receive(...messages: ServerMessage[]) {
    for (const msg of messages) socket.receive(msg);
    fixture.detectChanges();
  }
  /** Entra como `guestId` com uma sessão salva e recebe o estado. */
  function enter(guestId: string, partyState: PartyState) {
    create({ code: 'AB2C', name: 'x', token: 't' });
    receive({ type: 'guest:joined', guestId, token: 't' }, { type: 'state', state: partyState });
  }
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent!.replace(/\s+/g, ' ');
  const button = (name: string) =>
    [...el().querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === name,
    );
  function click(name: string) {
    button(name)!.click();
    fixture.detectChanges();
  }
  function type(selector: string, value: string) {
    const input = el().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  function submit(selector: string) {
    el()
      .querySelector(selector)!
      .closest('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    localStorage.clear();
    FakeSocket.instances = [];
    search.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: WEB_SOCKET, useValue: FakeSocket },
        { provide: SearchService, useValue: { search } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ code: ' ab2c ' }) } },
        },
      ],
    });
  });

  it('sem sessão envia party:peek e pede o nome da festa só se não há Anfitrião', () => {
    create();
    expect(socket.sent).toEqual([{ type: 'party:peek', code: 'AB2C' }]);
    receive({ type: 'party:info', code: 'AB2C', name: null, hasHost: false });
    expect(text()).toContain('Nome da festa');
    expect(text()).toContain('Seu nome');
    receive({ type: 'party:info', code: 'AB2C', name: 'Niver', hasHost: true });
    expect(text()).not.toContain('Nome da festa');
    expect(text()).toContain('Seu nome');
  });

  it('entra, salva a sessão e passa a retomar nas reconexões', () => {
    vi.useFakeTimers();
    create();
    receive({ type: 'party:info', code: 'AB2C', name: null, hasHost: false });
    type('#party-name', 'Niver');
    type('#guest-name', ' Ana ');
    submit('#guest-name');
    expect(socket.sent.at(-1)).toEqual({
      type: 'guest:join',
      code: 'AB2C',
      name: 'Ana',
      partyName: 'Niver',
    });
    receive({ type: 'guest:joined', guestId: 'g1', token: 'tok' });
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
      code: 'AB2C',
      name: 'Ana',
      token: 'tok',
    });
    socket.drop();
    vi.advanceTimersByTime(1000);
    socket = FakeSocket.instances.at(-1)!;
    socket.open();
    expect(socket.sent).toEqual([{ type: 'guest:resume', code: 'AB2C', token: 'tok' }]);
  });

  it('com sessão retoma sem formulário; guest_not_found limpa e volta ao formulário', () => {
    create({ code: 'AB2C', name: 'Ana', token: 't' });
    expect(socket.sent).toEqual([{ type: 'guest:resume', code: 'AB2C', token: 't' }]);
    expect(el().querySelector('#guest-name')).toBeNull();
    receive({ type: 'error', code: 'guest_not_found' });
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(socket.sent.at(-1)).toEqual({ type: 'party:peek', code: 'AB2C' });
    receive({ type: 'party:info', code: 'AB2C', name: 'Niver', hasHost: true });
    expect(el().querySelector('#guest-name')).not.toBeNull();
  });

  it('ignora a sessão de outra festa', () => {
    create({ code: 'ZZZZ', name: 'Ana', token: 't' });
    expect(socket.sent).toEqual([{ type: 'party:peek', code: 'AB2C' }]);
  });

  it('mostra o erro de nome repetido, que sobrevive ao estado de outra pessoa', () => {
    create();
    receive({ type: 'error', code: 'name_taken' }, { type: 'state', state: state() });
    expect(el().querySelector('[aria-live]')!.textContent).toContain(
      'Já tem alguém com esse nome nesta festa. Escolha outro.',
    );
  });

  it('party_not_found larga a festa antiga e oferece a tela inicial', () => {
    enter('g1', state());
    receive({ type: 'error', code: 'party_not_found' });
    expect(text()).toContain('Festa não encontrada');
    expect(text()).not.toContain('Niver');
    expect(el().querySelector('a')!.getAttribute('href')).toBe('/');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('Reações só durante a Apresentação de outra pessoa, com contador', () => {
    enter('g2', state());
    expect(button('Aplaudir')).toBeUndefined();
    receive({ type: 'state', state: playing('g2') });
    expect(button('Aplaudir')).toBeUndefined();
    receive({ type: 'state', state: playing('g1') });
    expect(text()).toContain('Restam 5');
    click('Tomate');
    expect(socket.sent.at(-1)).toEqual({ type: 'reaction:send', emoji: '🍅' });
    receive({
      type: 'state',
      state: playing('g1', { guests: [guest('g2', 'Bia', { reactionsLeft: 0 })] }),
    });
    expect(text()).toContain('Restam 0');
    expect(button('Aplaudir')!.disabled).toBe(true);
  });

  it('Convidado comum não vê controles de Anfitrião e remove só o próprio Pedido', () => {
    const queue = [
      { id: 'r1', guestId: 'g1', song },
      { id: 'r2', guestId: 'g2', song },
    ];
    enter('g2', playing('g1', { queue }));
    expect(button('Pular')).toBeUndefined();
    expect(button('Encerrar a festa')).toBeUndefined();
    expect(button('Remover o Pedido de Ana')).toBeUndefined();
    click('Remover');
    expect(socket.sent.at(-1)).toEqual({ type: 'request:remove', requestId: 'r2' });
  });

  it('Anfitrião pula, remove qualquer Pedido e confirma antes de encerrar', () => {
    enter('g1', playing('g2', { queue: [{ id: 'r2', guestId: 'g2', song }] }));
    click('Pular');
    expect(socket.sent.at(-1)).toEqual({ type: 'performance:skip' });
    click('Remover o Pedido de Bia');
    expect(socket.sent.at(-1)).toEqual({ type: 'request:remove', requestId: 'r2' });
    click('Encerrar a festa');
    expect(socket.sent.some((m) => m.type === 'party:end')).toBe(false);
    click('Cancelar');
    click('Encerrar a festa');
    click('Sim, encerrar');
    expect(socket.sent.at(-1)).toEqual({ type: 'party:end' });
  });

  it('link colado vira request:set sem chamar a busca', () => {
    enter('g1', state());
    type('#search', '  https://youtu.be/abc  ');
    submit('#search');
    expect(socket.sent.at(-1)).toEqual({ type: 'request:set', video: 'https://youtu.be/abc' });
    expect(search).not.toHaveBeenCalled();
  });

  it.each([
    'youtube.com/watch?v=dQw4w9WgXcQ',
    'www.youtube.com/watch?v=dQw4w9WgXcQ',
    'm.youtube.com/watch?v=dQw4w9WgXcQ',
    'music.youtube.com/watch?v=dQw4w9WgXcQ',
    'Youtu.be/dQw4w9WgXcQ',
  ])('link sem http também vira request:set: %s', (link) => {
    enter('g1', state());
    type('#search', link);
    submit('#search');
    // o servidor só entende o link com o esquema
    expect(socket.sent.at(-1)).toEqual({ type: 'request:set', video: `https://${link}` });
    expect(search).not.toHaveBeenCalled();
    receive({ type: 'state', state: playing('g1') });
    expect(el().querySelector<HTMLInputElement>('#search')!.value).toBe('');
  });

  it('texto que só cita o YouTube continua sendo busca', () => {
    search.mockResolvedValue([]);
    enter('g1', state());
    type('#search', 'youtube.com evidências');
    submit('#search');
    expect(search).toHaveBeenCalledWith('youtube.com evidências');
  });

  it('nomes são limitados por code points, como no servidor', () => {
    create();
    receive({ type: 'party:info', code: 'AB2C', name: null, hasHost: false });
    const enterButton = () => button('Entrar')!;
    type('#party-name', '🎤'.repeat(40));
    type('#guest-name', '🎤'.repeat(20));
    expect(el().querySelector('[maxlength]')).toBeNull();
    expect(enterButton().disabled).toBe(false);
    expect(text()).not.toContain('no máximo');
    type('#guest-name', '🎤'.repeat(21));
    expect(enterButton().disabled).toBe(true);
    expect(text()).toContain('Use no máximo 20 caracteres.');
    submit('#guest-name');
    expect(socket.sent.some((m) => m.type === 'guest:join')).toBe(false);
    // o servidor apara e normaliza antes de contar
    type('#guest-name', ` ${'a\u0303'.repeat(20)} `);
    expect(enterButton().disabled).toBe(false);
    type('#party-name', 'a'.repeat(41));
    expect(enterButton().disabled).toBe(true);
    expect(text()).toContain('Use no máximo 40 caracteres.');
  });

  it('link colado fica no campo até o Pedido ser aceito', () => {
    enter('g1', state());
    const field = () => el().querySelector<HTMLInputElement>('#search')!.value;
    type('#search', 'https://youtu.be/abc');
    submit('#search');
    receive({ type: 'error', code: 'video_not_embeddable' });
    expect(field()).toBe('https://youtu.be/abc');
    receive({ type: 'state', state: state() });
    expect(field()).toBe('https://youtu.be/abc');
    receive({ type: 'state', state: state({ queue: [{ id: 'r1', guestId: 'g1', song }] }) });
    expect(field()).toBe('');
    expect(text()).toContain('não deixa tocar fora do YouTube');
  });

  it('limpa o link quando o Pedido vira a Apresentação na hora', () => {
    enter('g1', state());
    type('#search', 'https://youtu.be/abc');
    submit('#search');
    receive({ type: 'state', state: playing('g1') });
    expect(el().querySelector<HTMLInputElement>('#search')!.value).toBe('');
  });

  it('o erro some na próxima ação do Convidado', () => {
    enter('g2', playing('g1'));
    receive({ type: 'error', code: 'no_reactions_left' });
    expect(text()).toContain('Suas Reações para esta música acabaram.');
    click('Aplaudir');
    expect(text()).not.toContain('Suas Reações para esta música acabaram.');
  });

  it('cancelar o encerramento devolve o foco a "Encerrar a festa"', async () => {
    enter('g1', state());
    document.body.appendChild(el());
    click('Encerrar a festa');
    await fixture.whenStable();
    expect(document.activeElement).toBe(button('Cancelar'));
    click('Cancelar');
    await fixture.whenStable();
    expect(document.activeElement).toBe(button('Encerrar a festa'));
    el().remove();
  });

  it('busca, lista os resultados e pede o escolhido', async () => {
    search.mockResolvedValue([{ ...song, durationLabel: '4:30' }]);
    enter('g1', state());
    type('#search', 'evidências');
    submit('#search');
    expect(button('Buscar')).toBeUndefined();
    expect(button('Buscando…')!.disabled).toBe(true);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('4:30');
    el().querySelector<HTMLButtonElement>('app-search-panel li button')!.click();
    expect(socket.sent.at(-1)).toEqual({ type: 'request:set', video: 'v1' });
  });

  it('avisa quando a busca vem vazia ou falha', async () => {
    enter('g1', state());
    search.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('502'));
    type('#search', 'xyz');
    for (const message of ['Nenhuma música encontrada', 'A busca falhou']) {
      submit('#search');
      await fixture.whenStable();
      fixture.detectChanges();
      expect(text()).toContain(message);
    }
  });

  it('encerrada: mostra o Pódio, limpa a sessão e para de reconectar', () => {
    const ranking = ['Ana', 'Bia', 'Caio', 'Duda'].map((name, i) => ({
      guestId: name,
      name,
      bestScore: 4 - i,
    }));
    enter('g1', state({ phase: 'ended', ranking }));
    expect(text()).toContain('Pódio');
    expect(text()).toContain('Caio');
    expect(text()).not.toContain('Duda');
    expect(text()).not.toContain('Reconectando…');
    expect(socket.readyState).toBe(3);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('mostra a faixa Reconectando… sem conexão', () => {
    enter('g1', state());
    expect(text()).not.toContain('Reconectando…');
    socket.drop();
    fixture.detectChanges();
    expect(text()).toContain('Reconectando…');
  });

  it('fecha a conexão ao sair da página', () => {
    create();
    fixture.destroy();
    expect(socket.readyState).toBe(3);
  });

  it('o erro antigo não fica ao lado do aviso de outra aba nem volta com "Usar aqui"', () => {
    const stale = 'Suas Reações para esta música acabaram.';
    enter('g2', state());
    receive({ type: 'error', code: 'no_reactions_left' });
    expect(text()).toContain(stale);
    receive({ type: 'guest:replaced' });
    expect(text()).toContain('outra aba');
    expect(text()).not.toContain(stale);
    // erro que chega depois do aviso
    receive({ type: 'error', code: 'no_reactions_left' });
    click('Usar aqui');
    expect(text()).not.toContain(stale);
  });

  it('substituída em outra aba: esconde a festa e "Usar aqui" retoma a sessão salva', () => {
    enter('g2', state());
    receive({ type: 'guest:replaced' });
    socket.drop();
    fixture.detectChanges();
    expect(text()).toContain('Esta festa foi aberta em outra aba ou aparelho.');
    expect(text()).not.toContain('Niver');
    expect(text()).not.toContain('Reconectando');
    expect(localStorage.getItem(KEY)).not.toBeNull();

    const before = FakeSocket.instances.length;
    click('Usar aqui');
    expect(FakeSocket.instances).toHaveLength(before + 1);
    socket = FakeSocket.instances.at(-1)!;
    socket.open();
    expect(socket.sent).toEqual([{ type: 'guest:resume', code: 'AB2C', token: 't' }]);
    receive({ type: 'guest:joined', guestId: 'g2', token: 't' }, { type: 'state', state: state() });
    expect(text()).toContain('Niver');
    expect(text()).not.toContain('outra aba');
  });
});

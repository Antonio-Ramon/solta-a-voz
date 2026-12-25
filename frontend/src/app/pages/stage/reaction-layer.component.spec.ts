import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SpriteMaterial, Texture } from 'three';
import { fakeRenderer } from './fake-renderer.spec-helper';
import { RENDERER_FACTORY } from './overlay';
import { pillCenterX, ReactionLayerComponent } from './reaction-layer.component';

const reaction = { guestName: '<b>Ana</b>', emoji: '👏', positive: true };

describe('ReactionLayerComponent', () => {
  let renderer: ReturnType<typeof fakeRenderer>;
  let factory: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<ReactionLayerComponent>;

  const text = () => (fixture.nativeElement as HTMLElement).textContent!;
  const add = (positive = true) => {
    fixture.componentInstance.add({ ...reaction, positive });
    fixture.detectChanges();
  };
  const wait = (ms: number) => {
    vi.advanceTimersByTime(ms);
    fixture.detectChanges();
  };
  function create(reduced = false) {
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    fixture = TestBed.createComponent(ReactionLayerComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    // jsdom não implementa canvas
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    renderer = fakeRenderer();
    factory = vi.fn(() => renderer);
    TestBed.configureTestingModule({
      providers: [{ provide: RENDERER_FACTORY, useValue: factory }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('movimento reduzido: sem renderer, texto estático por 3 s', () => {
    create(true);
    add();
    expect(factory).not.toHaveBeenCalled();
    expect(text()).toContain('👏 <b>Ana</b>');
    expect((fixture.nativeElement as HTMLElement).querySelector('b')).toBeNull();
    wait(2999);
    expect(text()).toContain('Ana');
    wait(1);
    expect(text()).not.toContain('Ana');
  });

  it('sem WebGL cai no texto estático', () => {
    factory.mockImplementation(() => {
      throw new Error('sem WebGL');
    });
    create();
    add();
    expect(text()).toContain('Ana');
  });

  it('cria o renderer, descarta textura e material e para o loop', () => {
    const texture = vi.spyOn(Texture.prototype, 'dispose');
    const material = vi.spyOn(SpriteMaterial.prototype, 'dispose');
    create();
    expect(factory).toHaveBeenCalledTimes(1);
    wait(1000);
    expect(renderer.render).not.toHaveBeenCalled();
    add();
    add(false);
    expect(text()).toBe('');
    wait(2000);
    expect(texture).not.toHaveBeenCalled();
    wait(1100);
    expect(texture).toHaveBeenCalledTimes(2);
    expect(material).toHaveBeenCalledTimes(2);
    const frames = renderer.render.mock.calls.length;
    wait(1000);
    expect(renderer.render).toHaveBeenCalledTimes(frames);
    add();
    wait(100);
    expect(renderer.render.mock.calls.length).toBeGreaterThan(frames);
  });

  it('clear descarta o que está vivo e para o loop', () => {
    const texture = vi.spyOn(Texture.prototype, 'dispose');
    create();
    add();
    wait(100);
    fixture.componentInstance.clear();
    expect(texture).toHaveBeenCalledTimes(1);
    const frames = renderer.render.mock.calls.length;
    wait(1000);
    expect(renderer.render).toHaveBeenCalledTimes(frames);
  });

  it('ao destruir descarta tudo, o renderer e o contexto', () => {
    const texture = vi.spyOn(Texture.prototype, 'dispose');
    create();
    add();
    fixture.destroy();
    expect(texture).toHaveBeenCalledTimes(1);
    expect(renderer.dispose).toHaveBeenCalled();
    expect(renderer.forceContextLoss).toHaveBeenCalled();
  });

  it('redimensiona e limita o pixel ratio a 2', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    create();
    vi.stubGlobal('innerWidth', 640);
    vi.stubGlobal('innerHeight', 360);
    window.dispatchEvent(new Event('resize'));
    expect(renderer.setPixelRatio).toHaveBeenLastCalledWith(2);
    expect(renderer.setSize).toHaveBeenLastCalledWith(640, 360);
  });

  it('sem roundRect no canvas (TV antiga) usa rect e não lança', () => {
    const ctx = {
      measureText: () => ({ width: 100 }),
      beginPath: vi.fn(),
      rect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillText: vi.fn(),
    };
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );
    create();
    expect(add).not.toThrow();
    expect(ctx.rect).toHaveBeenCalled();
  });

  it('a pílula fica a 4% ou mais das bordas da tela', () => {
    expect(pillCenterX(0, 1000, 200) - 100).toBe(40);
    expect(pillCenterX(0.999999, 1000, 200) + 100).toBeCloseTo(960, 2);
    expect(pillCenterX(0.5, 1000, 200)).toBe(500);
    // pílula que não cabe na área segura fica no centro
    expect(pillCenterX(0, 400, 390)).toBe(200);
  });

  it('com o loop parado (aba escondida), add libera os vencidos e aceita a nova', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    const texture = vi.spyOn(Texture.prototype, 'dispose');
    create();
    for (let i = 0; i < 40; i++) add();
    wait(3001);
    expect(texture).not.toHaveBeenCalled();
    add();
    expect(renderer.render).not.toHaveBeenCalled();
    expect(texture).toHaveBeenCalledTimes(40);
    // a nova entrou: é a única que sobra para descartar
    fixture.componentInstance.clear();
    expect(texture).toHaveBeenCalledTimes(41);
  });
});

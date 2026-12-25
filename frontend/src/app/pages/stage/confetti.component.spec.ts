import { TestBed } from '@angular/core/testing';
import { BufferGeometry, PointsMaterial } from 'three';
import { ConfettiComponent } from './confetti.component';
import { fakeRenderer } from './fake-renderer.spec-helper';
import { RENDERER_FACTORY } from './overlay';

describe('ConfettiComponent', () => {
  let renderer: ReturnType<typeof fakeRenderer>;
  let factory: ReturnType<typeof vi.fn>;

  function create(reduced: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
    const fixture = TestBed.createComponent(ConfettiComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    vi.useFakeTimers();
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

  it('movimento reduzido: sem renderer', () => {
    create(true);
    expect(factory).not.toHaveBeenCalled();
  });

  it('anima e, ao destruir, para e descarta tudo', () => {
    const geometry = vi.spyOn(BufferGeometry.prototype, 'dispose');
    const material = vi.spyOn(PointsMaterial.prototype, 'dispose');
    const fixture = create(false);
    vi.advanceTimersByTime(1000);
    expect(renderer.render.mock.calls.length).toBeGreaterThan(1);
    fixture.destroy();
    const frames = renderer.render.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(renderer.render).toHaveBeenCalledTimes(frames);
    expect(geometry).toHaveBeenCalled();
    expect(material).toHaveBeenCalled();
    expect(renderer.dispose).toHaveBeenCalled();
    expect(renderer.forceContextLoss).toHaveBeenCalled();
  });
});

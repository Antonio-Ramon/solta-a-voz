import { DestroyRef, ElementRef, InjectionToken, NgZone, inject } from '@angular/core';
import { OrthographicCamera, Scene, WebGLRenderer } from 'three';

export const RENDERER_FACTORY = new InjectionToken<() => WebGLRenderer | null>('RENDERER_FACTORY', {
  providedIn: 'root',
  factory: () => () => new WebGLRenderer({ alpha: true, antialias: true }),
});

/** Desenha um quadro; devolve `false` quando não há mais o que animar. */
type Frame = (now: number, width: number, height: number) => boolean;

/**
 * Camada WebGL em tela cheia dentro do componente, com unidades em pixels.
 * Devolve `null` com movimento reduzido ou sem WebGL.
 */
export function injectOverlay(frame: Frame, release: () => void) {
  const factory = inject(RENDERER_FACTORY);
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const zone = inject(NgZone);
  const destroyRef = inject(DestroyRef);

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  let renderer: WebGLRenderer | null;
  try {
    renderer = factory();
  } catch {
    return null;
  }
  if (!renderer) return null;
  const gl = renderer;

  const scene = new Scene();
  const camera = new OrthographicCamera();
  camera.position.z = 1;
  gl.domElement.setAttribute('aria-hidden', 'true');
  host.append(gl.domElement);

  // o Telão ocupa a janela inteira
  const resize = () => {
    camera.left = 0;
    camera.right = window.innerWidth;
    camera.top = window.innerHeight;
    camera.bottom = 0;
    camera.updateProjectionMatrix();
    gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    gl.setSize(window.innerWidth, window.innerHeight);
  };
  resize();
  window.addEventListener('resize', resize);

  let request = 0;
  const loop = () => {
    const more = frame(performance.now(), camera.right, camera.top);
    gl.render(scene, camera);
    request = more ? requestAnimationFrame(loop) : 0;
  };
  const stop = () => {
    cancelAnimationFrame(request);
    request = 0;
  };

  destroyRef.onDestroy(() => {
    stop();
    window.removeEventListener('resize', resize);
    release();
    gl.dispose();
    gl.forceContextLoss();
    gl.domElement.remove();
  });

  return {
    scene,
    start: () => {
      if (!request) zone.runOutsideAngular(() => (request = requestAnimationFrame(loop)));
    },
    stop,
    /** Redesenha agora, para apagar o que saiu da cena. */
    redraw: () => gl.render(scene, camera),
  };
}

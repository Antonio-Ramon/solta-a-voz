import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  output,
} from '@angular/core';

// valores de YT.PlayerState
const ENDED = 0;
const PLAYING = 1;
const LOAD_TIMEOUT_MS = 15000;

// o script é carregado uma vez por página
let api: Promise<void> | undefined;

function loadApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  return (api ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    // falha ou silêncio: não guarda a promessa, a próxima Apresentação tenta de novo
    const fail = () => {
      clearTimeout(timeout);
      api = undefined;
      // um YT pela metade impediria o script de carregar outra vez;
      // zera em vez de apagar: o `var YT` do script não é configurável
      window.YT = undefined;
      script.remove();
      reject();
    };
    const timeout = setTimeout(fail, LOAD_TIMEOUT_MS);
    script.onerror = fail;
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout);
      previous?.();
      resolve();
    };
    document.head.append(script);
  }));
}

/** Único ponto do app que usa a IFrame API do YouTube. */
@Component({
  selector: 'app-youtube-player',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
    :host ::ng-deep iframe {
      display: block;
      border: 0;
    }
  `,
})
export class YoutubePlayerComponent {
  readonly videoId = input.required<string>();
  /** Muda a cada Apresentação ou nova tentativa e força o recomeço, mesmo com o mesmo vídeo. */
  readonly playToken = input.required<string>();
  /** O iframe carregou. */
  readonly ready = output<void>();
  readonly started = output<void>();
  /** O navegador barrou o som automático. */
  readonly blocked = output<void>();
  readonly ended = output<void>();
  /** Problema com este vídeo (`onError` do player). */
  readonly failed = output<void>();
  /** A API do YouTube não carregou: não é culpa do vídeo. */
  readonly unavailable = output<void>();

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    effect((onCleanup) => {
      const videoId = this.videoId();
      this.playToken();
      let player: YT.Player | undefined;
      let dead = false;
      // a API troca este elemento pelo iframe
      const target = document.createElement('div');
      host.append(target);
      loadApi().then(
        () => {
          if (dead) return;
          player = new window.YT!.Player!(target, {
            host: 'https://www.youtube-nocookie.com',
            width: '100%',
            height: '100%',
            videoId,
            playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1 },
            events: {
              onReady: ({ target }) => {
                if (dead) return;
                this.ready.emit();
                target.playVideo();
              },
              onAutoplayBlocked: () => {
                if (!dead) this.blocked.emit();
              },
              onStateChange: ({ data }) => {
                if (dead) return;
                if (data === PLAYING) this.started.emit();
                if (data === ENDED) this.ended.emit();
              },
              onError: () => {
                if (!dead) this.failed.emit();
              },
            },
          });
        },
        () => {
          if (!dead) this.unavailable.emit();
        },
      );
      onCleanup(() => {
        dead = true;
        player?.destroy();
        host.replaceChildren();
      });
    });
  }
}

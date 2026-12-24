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

// o script é carregado uma vez por página
let api: Promise<void> | undefined;

function loadApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  return (api ??= new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    // falha de rede: a próxima Apresentação tenta de novo
    script.onerror = () => {
      api = undefined;
      script.remove();
      reject();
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
  /** Muda a cada Apresentação e força o recomeço, mesmo com o mesmo vídeo. */
  readonly playToken = input.required<string>();
  readonly started = output<void>();
  readonly ended = output<void>();
  readonly failed = output<void>();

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
          if (!dead) this.failed.emit();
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

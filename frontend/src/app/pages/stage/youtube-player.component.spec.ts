import { TestBed } from '@angular/core/testing';
import { YoutubePlayerComponent } from './youtube-player.component';

describe('YoutubePlayerComponent', () => {
  afterEach(() => (window.YT = undefined));

  it('não guarda o carregamento que estourou o prazo: o próximo tenta de novo', async () => {
    vi.useFakeTimers();
    const scripts = () => document.querySelectorAll('script[src*="iframe_api"]').length;
    const mount = () => {
      const fixture = TestBed.createComponent(YoutubePlayerComponent);
      fixture.componentRef.setInput('videoId', 'v1');
      fixture.componentRef.setInput('playToken', 'p1');
      const failed = vi.fn();
      fixture.componentInstance.failed.subscribe(failed);
      fixture.detectChanges();
      return failed;
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      const failed = mount();
      expect(scripts()).toBe(1);
      await vi.advanceTimersByTimeAsync(15000);
      expect(failed).toHaveBeenCalled();
      expect(scripts()).toBe(0);
    }
    vi.useRealTimers();
  });

  it('recarrega mesmo com o YT pela metade, que não pode ser apagado', async () => {
    vi.useFakeTimers();
    // como o `var YT` do iframe_api de verdade
    Object.defineProperty(window, 'YT', {
      value: { loading: 1 },
      writable: true,
      configurable: false,
    });
    const scripts = () => document.querySelectorAll('script[src*="iframe_api"]').length;
    for (let attempt = 0; attempt < 2; attempt++) {
      const fixture = TestBed.createComponent(YoutubePlayerComponent);
      fixture.componentRef.setInput('videoId', 'v1');
      fixture.componentRef.setInput('playToken', 'p1');
      const failed = vi.fn();
      fixture.componentInstance.failed.subscribe(failed);
      fixture.detectChanges();
      expect(scripts()).toBe(1);
      await vi.advanceTimersByTimeAsync(15000);
      expect(failed).toHaveBeenCalled();
      expect(scripts()).toBe(0);
      expect(window.YT).toBeUndefined();
    }
    vi.useRealTimers();
  });

  it('cria o player, repassa os eventos e destrói junto', async () => {
    const destroy = vi.fn();
    let options!: YT.PlayerOptions;
    const playVideo = vi.fn();
    window.YT = {
      Player: class {
        destroy = destroy;
        playVideo = playVideo;
        constructor(_target: HTMLElement, opts: YT.PlayerOptions) {
          options = opts;
        }
      },
    };
    const fixture = TestBed.createComponent(YoutubePlayerComponent);
    fixture.componentRef.setInput('videoId', 'v1');
    fixture.componentRef.setInput('playToken', 'p1');
    const events: string[] = [];
    const player = fixture.componentInstance;
    player.ready.subscribe(() => events.push('ready'));
    player.blocked.subscribe(() => events.push('blocked'));
    player.started.subscribe(() => events.push('started'));
    player.ended.subscribe(() => events.push('ended'));
    player.failed.subscribe(() => events.push('failed'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(options.videoId).toBe('v1');
    options.events.onReady({ target: { playVideo, destroy } });
    expect(playVideo).toHaveBeenCalled();
    options.events.onAutoplayBlocked();
    options.events.onStateChange({ data: 1 });
    options.events.onStateChange({ data: 0 });
    options.events.onError();
    expect(events).toEqual(['ready', 'blocked', 'started', 'ended', 'failed']);

    fixture.destroy();
    expect(destroy).toHaveBeenCalled();
    // evento atrasado de um player destruído é ignorado
    options.events.onError();
    expect(events).toHaveLength(5);
  });
});

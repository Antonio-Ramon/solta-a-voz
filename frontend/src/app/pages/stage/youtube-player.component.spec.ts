import { TestBed } from '@angular/core/testing';
import { YoutubePlayerComponent } from './youtube-player.component';

describe('YoutubePlayerComponent', () => {
  afterEach(() => delete window.YT);

  it('cria o player, repassa os eventos e destrói junto', async () => {
    const destroy = vi.fn();
    let options!: YT.PlayerOptions;
    window.YT = {
      Player: class {
        destroy = destroy;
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
    player.started.subscribe(() => events.push('started'));
    player.ended.subscribe(() => events.push('ended'));
    player.failed.subscribe(() => events.push('failed'));
    fixture.detectChanges();
    await fixture.whenStable();

    expect(options.videoId).toBe('v1');
    options.events.onStateChange({ data: 1 });
    options.events.onStateChange({ data: 0 });
    options.events.onError();
    expect(events).toEqual(['started', 'ended', 'failed']);

    fixture.destroy();
    expect(destroy).toHaveBeenCalled();
    // evento atrasado de um player destruído é ignorado
    options.events.onError();
    expect(events).toHaveLength(3);
  });
});

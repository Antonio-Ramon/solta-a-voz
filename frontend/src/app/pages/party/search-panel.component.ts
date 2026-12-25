import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import type { SearchResult } from '@solta-a-voz/shared';
import { SearchService } from './search.service';

const SCHEME = /^https?:\/\//i;
const YOUTUBE_HOST = /^((www|m|music)\.)?(youtube\.com|youtu\.be)\//i;

@Component({
  selector: 'app-search-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="search-title">
      <h2 id="search-title">Buscar música</h2>
      <form role="search" (submit)="submit($event)">
        <input
          #field
          class="field"
          id="search"
          type="search"
          aria-label="Música, artista ou link do YouTube"
          placeholder="Música, artista ou link"
          enterkeyhint="search"
          autocomplete="off"
        />
        <button class="btn-secondary" type="submit" [disabled]="loading()">
          {{ loading() ? 'Buscando…' : 'Buscar' }}
        </button>
      </form>
      <div aria-live="polite">
        @if (failed()) {
          <p>A busca falhou. Tente de novo ou cole o link do YouTube.</p>
        } @else if (results()?.length === 0) {
          <p>Nenhuma música encontrada.</p>
        }
      </div>
      <ul>
        @for (result of results(); track result.videoId) {
          <li>
            <button type="button" (click)="pick.emit(result.videoId)">
              <img
                [src]="'https://i.ytimg.com/vi/' + result.videoId + '/mqdefault.jpg'"
                alt=""
                width="112"
                height="63"
                loading="lazy"
              />
              <span>
                <strong>{{ result.title }}</strong>
                <small>
                  {{ result.channel }}
                  @if (result.durationLabel) {
                    · {{ result.durationLabel }}
                  }
                </small>
                @if (result.videoId === chosenVideoId()) {
                  <small>✓ No seu Pedido</small>
                }
              </span>
            </button>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    form {
      display: flex;
      gap: 0.5rem;
    }
    form button {
      flex: none;
    }
    ul {
      /* a Fila fica logo abaixo: os resultados rolam dentro da própria lista */
      max-height: 24rem;
      overflow-y: auto;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li button {
      display: flex;
      gap: 0.75rem;
      width: 100%;
      margin-top: 0.5rem;
      padding: 0.5rem;
      border: 0;
      border-radius: 1rem;
      background: transparent;
      color: inherit;
      text-align: left;
      cursor: pointer;
    }
    img {
      flex: none;
      border-radius: 0.5rem;
      object-fit: cover;
    }
    span {
      display: flex;
      flex-direction: column;
      min-width: 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class SearchPanelComponent {
  private readonly searchService = inject(SearchService);
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  /** Vídeo do Pedido atual, marcado na lista. */
  readonly chosenVideoId = input<string>();
  /** Muda quando um Pedido é aceito: só então o link colado sai do campo. */
  readonly acceptedKey = input<string>();
  /** Id do vídeo escolhido ou link colado. */
  readonly pick = output<string>();
  readonly searched = output<void>();

  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly results = signal<SearchResult[] | null>(null);

  private sentLink: string | null = null;

  constructor() {
    effect(() => {
      if (!this.acceptedKey() || !this.sentLink) return;
      const input = this.field().nativeElement;
      if (input.value.trim() === this.sentLink) input.value = '';
      this.sentLink = null;
    });
  }

  focus(): void {
    this.field().nativeElement.focus();
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    const input = this.field().nativeElement;
    const text = input.value.trim();
    if (!text || this.loading()) return;
    // link vai direto para o servidor, que sabe extrair o id
    const hasScheme = SCHEME.test(text);
    if (hasScheme || YOUTUBE_HOST.test(text)) {
      this.sentLink = text;
      this.pick.emit(hasScheme ? text : `https://${text}`);
      return;
    }
    this.searched.emit();
    this.loading.set(true);
    this.failed.set(false);
    this.results.set(null);
    try {
      this.results.set(await this.searchService.search(text));
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}

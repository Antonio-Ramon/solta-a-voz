import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { RankingEntry } from '@solta-a-voz/shared';

@Component({
  selector: 'app-podium',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="podium-title">
      <h2 id="podium-title">Pódio</h2>
      <ol>
        @for (entry of top(); track entry.guestId; let i = $index) {
          <li>
            <span aria-hidden="true">{{ medals[i] }}</span>
            <strong>{{ entry.name }}</strong>
            <span>Nota {{ entry.bestScore }}</span>
          </li>
        } @empty {
          <li>Ninguém recebeu Nota nesta festa.</li>
        }
      </ol>
    </section>
  `,
  styles: `
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
      text-align: center;
    }
    li {
      display: flex;
      justify-content: center;
      gap: 0.75rem;
      padding: 0.5rem 0;
      font-size: 1.25rem;
      overflow-wrap: anywhere;
    }
    li:first-child {
      font-size: 1.75rem;
    }
  `,
})
export class PodiumComponent {
  readonly ranking = input.required<RankingEntry[]>();
  protected readonly top = computed(() => this.ranking().slice(0, 3));
  protected readonly medals = ['🥇', '🥈', '🥉'];
}

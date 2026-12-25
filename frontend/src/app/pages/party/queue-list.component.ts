import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { GuestView, RequestView } from '@solta-a-voz/shared';

@Component({
  selector: 'app-queue-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="queue-title">
      <h2 id="queue-title">Fila</h2>
      @if (items().length) {
        <ol>
          @for (item of items(); track item.id) {
            <li>
              <span>
                <strong>{{ item.guestName }}</strong>
                <small>{{ item.title }}</small>
              </span>
              <!-- o próprio Pedido é removido no cartão "Seu Pedido" -->
              @if (isHost() && !item.mine) {
                <button
                  class="btn-secondary"
                  type="button"
                  [attr.aria-label]="'Remover o Pedido de ' + item.guestName"
                  (click)="remove.emit(item.id)"
                >
                  ✕
                </button>
              }
            </li>
          }
        </ol>
      } @else {
        <p>A Fila está vazia.</p>
      }
    </section>
  `,
  styles: `
    ol {
      margin: 0;
      padding-left: 1.5rem;
    }
    li {
      padding: 0.25rem 0;
    }
    li span {
      display: inline-flex;
      flex-direction: column;
      max-width: calc(100% - 3.5rem);
      vertical-align: middle;
      overflow-wrap: anywhere;
    }
    button {
      float: right;
    }
  `,
})
export class QueueListComponent {
  readonly queue = input.required<RequestView[]>();
  readonly guests = input.required<GuestView[]>();
  readonly myId = input.required<string>();
  readonly isHost = input(false);
  readonly remove = output<string>();

  protected readonly items = computed(() =>
    this.queue().map((request) => ({
      id: request.id,
      title: request.song.title,
      mine: request.guestId === this.myId(),
      guestName: this.guests().find((g) => g.id === request.guestId)?.name ?? '',
    })),
  );
}

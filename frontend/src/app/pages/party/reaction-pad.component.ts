import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NEGATIVE_EMOJIS, POSITIVE_EMOJIS } from '@solta-a-voz/shared';

type Emoji = (typeof POSITIVE_EMOJIS)[number] | (typeof NEGATIVE_EMOJIS)[number];

const LABELS: Record<Emoji, string> = {
  '👏': 'Aplaudir',
  '🔥': 'Fogo',
  '❤️': 'Coração',
  '🎉': 'Festejar',
  '🤩': 'Uau',
  '🙌': 'Mãos para o alto',
  '👎': 'Não curti',
  '😴': 'Sono',
  '🍅': 'Tomate',
};

@Component({
  selector: 'app-reaction-pad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="reaction-title">
      <h2 id="reaction-title">Reações</h2>
      <p aria-live="polite">Restam {{ reactionsLeft() }}</p>
      <div>
        @for (emoji of emojis; track emoji) {
          <button
            class="btn-secondary"
            type="button"
            [attr.aria-label]="labels[emoji]"
            [disabled]="reactionsLeft() === 0"
            (click)="react.emit(emoji)"
          >
            {{ emoji }}
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    div {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.5rem;
    }
    button {
      width: 3.5rem;
      height: 3.5rem;
      padding: 0;
      font-size: 1.75rem;
    }
    button:active:enabled {
      transform: scale(0.9);
    }
  `,
})
export class ReactionPadComponent {
  readonly reactionsLeft = input.required<number>();
  readonly react = output<string>();

  protected readonly emojis = [...POSITIVE_EMOJIS, ...NEGATIVE_EMOJIS];
  protected readonly labels = LABELS;
}

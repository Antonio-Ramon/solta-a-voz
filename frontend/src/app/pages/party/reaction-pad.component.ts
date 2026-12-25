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
      @for (group of groups; track group.title) {
        <h3 [id]="group.id">{{ group.title }}</h3>
        <div role="group" [attr.aria-labelledby]="group.id" [class.negative]="group.negative">
          @for (emoji of group.emojis; track emoji) {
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
      }
    </section>
  `,
  styles: `
    h3 {
      margin: 0.75rem 0 0.5rem;
      font-size: 1rem;
    }
    div {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.75rem;
      border: 2px solid #ffc93c;
      border-radius: 1rem;
    }
    div.negative {
      border-color: #ff4f9a;
    }
    button {
      width: 3.5rem;
      height: 3.5rem;
      padding: 0;
      font-size: 1.75rem;
      transition: transform 0.15s;
    }
    button:active:enabled {
      transform: scale(0.8) rotate(-8deg);
    }
  `,
})
export class ReactionPadComponent {
  readonly reactionsLeft = input.required<number>();
  readonly react = output<string>();

  protected readonly groups: { id: string; title: string; emojis: readonly Emoji[]; negative: boolean }[] = [
    { id: 'reactions-up', title: 'Sobem a Nota (+1)', emojis: POSITIVE_EMOJIS, negative: false },
    { id: 'reactions-down', title: 'Baixam a Nota (−1)', emojis: NEGATIVE_EMOJIS, negative: true },
  ];
  protected readonly labels = LABELS;
}

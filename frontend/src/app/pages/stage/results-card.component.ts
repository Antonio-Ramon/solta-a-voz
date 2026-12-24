import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-results-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-live="polite">
      <p class="singer">{{ singer() }}</p>
      <p class="title">{{ title() }}</p>
      <p class="score">Nota {{ score() }}</p>
    </section>
  `,
  styles: `
    @import (reference) '../../../theme/tokens.less';

    section {
      max-width: 90vw;
      padding: 4vh 6vw;
      text-align: center;
      overflow-wrap: anywhere;
      animation: pop 0.5s ease-out;
    }
    p {
      margin: 0;
      font-family: @font-title;
      font-weight: 800;
    }
    .singer {
      font-size: clamp(2.5rem, 6vw, 8rem);
    }
    .title {
      color: @text-soft;
      font-size: clamp(1.25rem, 2vw, 2.5rem);
    }
    .score {
      color: @gold;
      font-size: clamp(5rem, 14vw, 18rem);
      line-height: 1.1;
    }
    @keyframes pop {
      from {
        transform: scale(0.8);
        opacity: 0;
      }
    }
  `,
})
export class ResultsCardComponent {
  readonly singer = input.required<string>();
  readonly title = input.required<string>();
  readonly score = input.required<number>();
}

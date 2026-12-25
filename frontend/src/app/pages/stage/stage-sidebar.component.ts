import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { QrCodeComponent } from './qr-code.component';

export interface QueueEntry {
  id: string;
  name: string;
  title: string;
}

/** Coluna ao lado do vídeo: quem canta, quem vem depois e como entrar. */
@Component({
  selector: 'app-stage-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [QrCodeComponent],
  template: `
    <div>
      <p class="label">Cantor</p>
      <p class="singer">{{ singer() }}</p>
    </div>
    <div class="next">
      <p class="label">Próximos da Fila</p>
      <ol>
        @for (entry of next(); track entry.id) {
          <li>
            <strong>{{ entry.name }}</strong
            ><span>{{ entry.title }}</span>
          </li>
        } @empty {
          <li><span>Faça um Pedido!</span></li>
        }
      </ol>
    </div>
    <div class="join">
      <app-qr-code [url]="url()" [size]="160" />
      <p class="code">{{ code() }}</p>
      <p class="url">{{ url() }}</p>
    </div>
  `,
  styles: `
    @import (reference) '../../../theme/tokens.less';

    :host {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 2vh;
      min-height: 0;
      padding: 2vh 1.25vw;
      background: @panel;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    p {
      margin: 0;
    }
    .label {
      color: @text-soft;
      font-size: 1rem;
    }
    .singer {
      color: @gold;
      font-family: @font-title;
      font-size: clamp(1.75rem, 2.8vw, 4rem);
      font-weight: 800;
      line-height: 1.1;
    }
    .next {
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }
    ol {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      margin-top: 1vh;
      font-size: 1.25rem;

      span {
        display: block;
        overflow: hidden;
        color: @text-soft;
        font-size: 1rem;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
    .join {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .code {
      font-family: @font-title;
      font-size: 2.5rem;
      font-weight: 800;
      letter-spacing: 0.15em;
    }
    .url {
      color: @text-soft;
      font-size: 0.875rem;
    }
  `,
})
export class StageSidebarComponent {
  readonly url = input.required<string>();
  readonly code = input.required<string>();
  readonly singer = input.required<string>();
  readonly next = input.required<QueueEntry[]>();
}

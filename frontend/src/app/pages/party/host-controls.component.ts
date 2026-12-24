import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'app-host-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card" aria-labelledby="host-title">
      <h2 id="host-title">Anfitrião</h2>
      <div>
        @if (confirming()) {
          <p>Encerrar a festa para todo mundo?</p>
          <button #cancel class="btn-secondary" type="button" (click)="confirming.set(false)">
            Cancelar
          </button>
          <button class="btn-secondary" type="button" (click)="end.emit()">Sim, encerrar</button>
        } @else {
          <button class="btn-secondary" type="button" [disabled]="!canSkip()" (click)="skip.emit()">
            Pular
          </button>
          <button class="btn-secondary" type="button" (click)="confirming.set(true)">
            Encerrar a festa
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    div {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    p {
      width: 100%;
      margin: 0;
    }
  `,
})
export class HostControlsComponent {
  readonly canSkip = input.required<boolean>();
  readonly skip = output<void>();
  readonly end = output<void>();

  protected readonly confirming = signal(false);
  private readonly cancel = viewChild<ElementRef<HTMLButtonElement>>('cancel');

  constructor() {
    // o botão focado some ao pedir confirmação: o foco vai para "Cancelar"
    effect(() => this.cancel()?.nativeElement.focus());
  }
}

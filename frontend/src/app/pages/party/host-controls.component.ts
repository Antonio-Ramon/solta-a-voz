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
          <button #cancel class="btn-secondary" type="button" (click)="cancelEnd()">
            Cancelar
          </button>
          <button class="btn-secondary" type="button" (click)="end.emit()">Sim, encerrar</button>
        } @else {
          <button class="btn-secondary" type="button" [disabled]="!canSkip()" (click)="skip.emit()">
            Pular
          </button>
          <button #opener class="btn-secondary" type="button" (click)="confirming.set(true)">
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

  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
  private returnFocus = false;

  constructor() {
    // o botão focado some a cada troca: o foco segue para "Cancelar" e depois volta
    effect(() => {
      const cancel = this.cancel();
      const opener = this.opener();
      if (cancel) cancel.nativeElement.focus();
      else if (opener && this.returnFocus) {
        this.returnFocus = false;
        opener.nativeElement.focus();
      }
    });
  }

  protected cancelEnd(): void {
    this.returnFocus = true;
    this.confirming.set(false);
  }
}

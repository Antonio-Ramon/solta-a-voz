import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './home.page.less',
  template: `
    <main>
      <h1>Solta a Voz</h1>
      <button class="btn-primary" type="button" (click)="openStage()">
        Abrir a festa no Telão
      </button>
      <form class="card" (submit)="join($event)">
        <label for="party-code">Código da festa</label>
        <input
          #input
          id="party-code"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          (input)="typed.set(input.value)"
        />
        <button class="btn-primary" type="submit" [disabled]="!valid()">Entrar</button>
      </form>
    </main>
  `,
})
export class HomePage {
  private readonly router = inject(Router);
  protected readonly typed = signal('');
  private readonly code = computed(() => this.typed().trim().toUpperCase());
  protected readonly valid = computed(() => this.code().length === 4);

  protected openStage(): void {
    // a marca avisa o Telão que o clique já aconteceu
    void this.router.navigate(['/tv', 'nova'], { state: { opened: true } });
  }

  protected join(event: Event): void {
    event.preventDefault();
    if (this.valid()) void this.router.navigate(['/festa', this.code()]);
  }
}

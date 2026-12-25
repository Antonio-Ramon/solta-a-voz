import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  NEGATIVE_EMOJIS,
  POSITIVE_EMOJIS,
  REACTIONS_PER_PERFORMANCE,
} from '@solta-a-voz/shared';

const STEPS = [
  { icon: '📺', title: 'Abra o Telão', text: 'Na TV ou no notebook, toque em "Abrir a festa no Telão".' },
  { icon: '📱', title: 'Entre pelo celular', text: 'Aponte a câmera para o QR Code ou digite o código de 4 caracteres.' },
  { icon: '🎤', title: 'Peça sua música', text: 'Busque a música e entre na Fila. O Telão toca na ordem de chegada.' },
  { icon: '🏆', title: 'Reaja e ganhe Nota', text: 'Quem assiste manda Reações. No fim da música, o Telão mostra a Nota.' },
];

@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './home.page.less',
  template: `
    <div class="floaters" aria-hidden="true">
      @for (emoji of floaters; track $index) {
        <span>{{ emoji }}</span>
      }
    </div>
    <main>
      <header>
        <h1>Solta a Voz</h1>
        <p class="tagline">O Telão toca, o celular escolhe a música e a galera dá a Nota.</p>
      </header>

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

      <section aria-labelledby="how-title">
        <h2 id="how-title">Como funciona</h2>
        <ol class="steps">
          @for (step of steps; track step.title) {
            <li class="card">
              <span class="icon" aria-hidden="true">{{ step.icon }}</span>
              <div>
                <h3>{{ step.title }}</h3>
                <p>{{ step.text }}</p>
              </div>
            </li>
          }
        </ol>
      </section>

      <section class="card" aria-labelledby="reactions-title">
        <h2 id="reactions-title">Reações e Nota</h2>
        <div class="group positive">
          <h3>Sobem a Nota <strong>+1</strong></h3>
          <p class="emojis" aria-hidden="true">
            @for (emoji of positive; track emoji) {
              <span>{{ emoji }}</span>
            }
          </p>
        </div>
        <div class="group negative">
          <h3>Baixam a Nota <strong>−1</strong></h3>
          <p class="emojis" aria-hidden="true">
            @for (emoji of negative; track emoji) {
              <span>{{ emoji }}</span>
            }
          </p>
        </div>
        <p>
          Cada Convidado tem {{ perPerformance }} Reações por música, e quem canta não reage à
          própria Apresentação. A Nota é a soma de tudo e pode ficar negativa.
        </p>
      </section>
    </main>
  `,
})
export class HomePage {
  private readonly router = inject(Router);
  protected readonly typed = signal('');
  private readonly code = computed(() => this.typed().trim().toUpperCase());
  protected readonly valid = computed(() => this.code().length === 4);

  protected readonly steps = STEPS;
  protected readonly positive = POSITIVE_EMOJIS;
  protected readonly negative = NEGATIVE_EMOJIS;
  protected readonly perPerformance = REACTIONS_PER_PERFORMANCE;
  protected readonly floaters = ['🎤', '🎵', '🔥', '👏', '🎶', '❤️', '🎉', '🍅'];

  protected openStage(): void {
    // a marca avisa o Telão que o clique já aconteceu
    void this.router.navigate(['/tv', 'nova'], { state: { opened: true } });
  }

  protected join(event: Event): void {
    event.preventDefault();
    if (this.valid()) void this.router.navigate(['/festa', this.code()]);
  }
}

import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

export interface JoinData {
  name: string;
  partyName?: string;
}

@Component({
  selector: 'app-join-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="card" (submit)="submit($event)">
      @if (needsPartyName()) {
        <label for="party-name">Nome da festa</label>
        <input
          #party
          class="field"
          id="party-name"
          maxlength="40"
          autocomplete="off"
          (input)="partyName.set(party.value)"
        />
      }
      <label for="guest-name">Seu nome</label>
      <input
        #guest
        class="field"
        id="guest-name"
        maxlength="20"
        autocomplete="nickname"
        (input)="name.set(guest.value)"
      />
      <button class="btn-primary" type="submit" [disabled]="disabled() || !valid()">Entrar</button>
    </form>
  `,
  styles: 'form { display: flex; flex-direction: column; gap: 0.75rem; }',
})
export class JoinFormComponent {
  readonly needsPartyName = input.required<boolean>();
  readonly disabled = input(false);
  readonly join = output<JoinData>();

  protected readonly name = signal('');
  protected readonly partyName = signal('');
  protected readonly valid = computed(
    () => !!this.name().trim() && (!this.needsPartyName() || !!this.partyName().trim()),
  );

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.disabled() || !this.valid()) return;
    const partyName = this.needsPartyName() ? this.partyName().trim() : undefined;
    this.join.emit({ name: this.name().trim(), ...(partyName && { partyName }) });
  }
}

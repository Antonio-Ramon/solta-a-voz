import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

export interface JoinData {
  name: string;
  partyName?: string;
}

const MAX_NAME = 20;
const MAX_PARTY_NAME = 40;

// conta como o servidor: code points do nome aparado e normalizado
const tooLong = (value: string, max: number) => [...value.normalize('NFC').trim()].length > max;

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
          autocomplete="off"
          aria-describedby="party-name-error"
          [attr.aria-invalid]="partyNameTooLong()"
          (input)="partyName.set(party.value)"
        />
        @if (partyNameTooLong()) {
          <small id="party-name-error" role="alert">Use no máximo 40 caracteres.</small>
        }
      }
      <label for="guest-name">Seu nome</label>
      <input
        #guest
        class="field"
        id="guest-name"
        autocomplete="nickname"
        aria-describedby="guest-name-error"
        [attr.aria-invalid]="nameTooLong()"
        (input)="name.set(guest.value)"
      />
      @if (nameTooLong()) {
        <small id="guest-name-error" role="alert">Use no máximo 20 caracteres.</small>
      }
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
  protected readonly nameTooLong = computed(() => tooLong(this.name(), MAX_NAME));
  protected readonly partyNameTooLong = computed(() => tooLong(this.partyName(), MAX_PARTY_NAME));
  protected readonly valid = computed(
    () =>
      !!this.name().trim() &&
      !this.nameTooLong() &&
      (!this.needsPartyName() || (!!this.partyName().trim() && !this.partyNameTooLong())),
  );

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.disabled() || !this.valid()) return;
    const partyName = this.needsPartyName() ? this.partyName().trim() : undefined;
    this.join.emit({ name: this.name().trim(), ...(partyName && { partyName }) });
  }
}

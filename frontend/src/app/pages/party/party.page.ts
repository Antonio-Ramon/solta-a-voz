import { ChangeDetectionStrategy, Component } from '@angular/core';

// provisório: a tela de verdade vem em outra tarefa
@Component({
  selector: 'app-party-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1>Festa</h1>',
})
export class PartyPage {}

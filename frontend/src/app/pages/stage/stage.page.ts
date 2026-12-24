import { ChangeDetectionStrategy, Component } from '@angular/core';

// provisório: a tela de verdade vem em outra tarefa
@Component({
  selector: 'app-stage-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<h1>Telão</h1>',
})
export class StagePage {}

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  viewChild,
} from '@angular/core';
import { toCanvas } from 'qrcode';

@Component({
  selector: 'app-qr-code',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas role="img" [attr.aria-label]="'QR Code para ' + url()"></canvas>`,
  styles: `
    canvas {
      display: block;
      border-radius: 0.75rem;
    }
  `,
})
export class QrCodeComponent {
  readonly url = input.required<string>();
  readonly size = input.required<number>();
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect(() => {
      // escuro sobre branco com margem: a câmera lê mesmo no tema escuro
      toCanvas(this.canvas().nativeElement, this.url(), {
        width: this.size(),
        margin: 4,
        color: { dark: '#000000', light: '#ffffff' },
      }).catch(() => {
        // sem canvas, o link e o código continuam escritos ao lado
      });
    });
  }
}

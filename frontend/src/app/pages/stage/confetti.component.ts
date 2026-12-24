import { ChangeDetectionStrategy, Component } from '@angular/core';
import { BufferAttribute, BufferGeometry, Color, Points, PointsMaterial } from 'three';
import { injectOverlay } from './overlay';

const PIECES = 300;
// dourado, rosa e ciano do tema
const COLORS = ['#ffc93c', '#ff4f9a', '#3de0ff'].map((hex) => new Color(hex));

@Component({
  selector: 'app-confetti',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  styles: `
    :host {
      position: absolute;
      inset: 0;
      z-index: 2;
      pointer-events: none;
    }
  `,
})
export class ConfettiComponent {
  constructor() {
    const pieces = Array.from({ length: PIECES }, () => ({
      x: Math.random(),
      // atraso, em telas de altura, para o confete começar caindo de cima
      delay: Math.random() * 0.6,
      speed: 0.25 + Math.random() * 0.25,
      sway: Math.random() * Math.PI * 2,
    }));
    const positions = new BufferAttribute(new Float32Array(PIECES * 3), 3);
    const colors = new BufferAttribute(new Float32Array(PIECES * 3), 3);
    pieces.forEach((_, i) => {
      const { r, g, b } = COLORS[i % COLORS.length];
      colors.setXYZ(i, r, g, b);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', positions);
    geometry.setAttribute('color', colors);
    const material = new PointsMaterial({ size: 10, vertexColors: true });
    const points = new Points(geometry, material);
    // as posições mudam a cada quadro
    points.frustumCulled = false;

    const born = performance.now();
    const overlay = injectOverlay(
      (now, width, height) => {
        const seconds = (now - born) / 1000;
        pieces.forEach((piece, i) => {
          // negativo (ainda não entrou) fica acima da tela; depois repete
          const fallen = (seconds * piece.speed - piece.delay) % 1;
          const x = piece.x * width + Math.sin(seconds * 2 + piece.sway) * 20;
          positions.setXYZ(i, x, height * (1 - fallen), 0);
        });
        positions.needsUpdate = true;
        return true;
      },
      () => {
        geometry.dispose();
        material.dispose();
      },
    );
    overlay?.scene.add(points);
    overlay?.start();
  }
}

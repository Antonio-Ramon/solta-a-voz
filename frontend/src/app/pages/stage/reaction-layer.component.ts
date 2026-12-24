import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { CanvasTexture, SRGBColorSpace, Sprite, SpriteMaterial } from 'three';
import { injectOverlay } from './overlay';
import {
  FlyingReaction,
  MAX_REACTIONS_ON_SCREEN,
  REACTION_LIFETIME_MS,
  ReactionQueue,
} from './reaction-queue';

const PILL_HEIGHT = 128;
// largura máxima: cabem os 20 caracteres de um nome comum
const PILL_MAX_WIDTH = 640;
const NAME_X = 144;
const NAME_PAD = 48;
const NAME_FONT = "800 44px 'Nunito', system-ui, sans-serif";

/** Emoji e nome em uma pílula do tamanho do texto. O nome vem de outra pessoa: só `fillText`. */
function drawPill({ emoji, guestName, positive }: FlyingReaction): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PILL_MAX_WIDTH;
  canvas.height = PILL_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.font = NAME_FONT;
  const room = PILL_MAX_WIDTH - NAME_X - NAME_PAD;
  let name = guestName;
  const letters = Array.from(guestName);
  while (letters.length && ctx.measureText(name).width > room) {
    letters.pop();
    name = `${letters.join('')}…`;
  }
  // mudar a largura zera o contexto: tudo abaixo vem depois
  const width = Math.ceil(NAME_X + ctx.measureText(name).width + NAME_PAD);
  canvas.width = width;

  ctx.beginPath();
  // TV antiga (antes do Chrome 99 / Safari 16) não tem roundRect: pílula de canto reto
  if (ctx.roundRect) ctx.roundRect(4, 4, width - 8, PILL_HEIGHT - 8, PILL_HEIGHT / 2);
  else ctx.rect(4, 4, width - 8, PILL_HEIGHT - 8);
  ctx.fillStyle = 'rgba(23, 13, 43, 0.88)';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = positive ? '#ffc93c' : '#ff4f9a';
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f6f1ff';
  ctx.font = '72px system-ui, sans-serif';
  ctx.fillText(emoji, 36, PILL_HEIGHT / 2 + 4);
  ctx.font = NAME_FONT;
  ctx.fillText(name, NAME_X, PILL_HEIGHT / 2 + 4);
  return canvas;
}

/** Centro da pílula para `x` em [0, 1), a 4% ou mais das bordas: a TV corta a beirada (overscan). */
export function pillCenterX(x: number, width: number, pillWidth: number): number {
  return width / 2 + (x - 0.5) * Math.max(0, width * 0.92 - pillWidth);
}

@Component({
  selector: 'app-reaction-layer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // sem pointer-events: o clique em "começar" precisa chegar ao player
  styles: `
    @import (reference) '../../../theme/tokens.less';

    :host {
      position: absolute;
      inset: 0;
      z-index: 2;
      pointer-events: none;
    }
    ul {
      position: absolute;
      inset: auto 0 0 0;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 1vh 1vw;
      margin: 0;
      padding: 2vh 2vw;
      list-style: none;
      font-size: clamp(1.25rem, 2vw, 2.5rem);
    }
    li {
      padding: 0.25em 0.75em;
      border: 2px solid @gold;
      border-radius: 99em;
      background: @panel;
    }
    li[data-positive='false'] {
      border-color: @pink;
    }
  `,
  template: `
    @if (items().length) {
      <ul>
        @for (item of items(); track item.id) {
          <li [attr.data-positive]="item.positive">{{ item.emoji }} {{ item.guestName }}</li>
        }
      </ul>
    }
  `,
})
export class ReactionLayerComponent {
  /** Só é usada sem animação (movimento reduzido ou sem WebGL). */
  protected readonly items = signal<FlyingReaction[]>([]);
  private readonly queue = new ReactionQueue(MAX_REACTIONS_ON_SCREEN);
  private readonly sprites = new Map<number, { sprite: Sprite; item: FlyingReaction }>();
  private readonly overlay = injectOverlay(
    (now, width, height) => this.frame(now, width, height),
    () => this.sweep([]),
  );

  add(reaction: Pick<FlyingReaction, 'guestName' | 'emoji' | 'positive'>): void {
    const now = performance.now();
    // o loop para em aba escondida: libera os vencidos antes de contar vaga
    this.sweep(this.queue.tick(now));
    const item = this.queue.add(reaction, now);
    if (!item) return;
    if (!this.overlay) {
      this.items.set(this.queue.tick(now));
      setTimeout(
        () => this.items.set(this.queue.tick(item.bornAt + REACTION_LIFETIME_MS)),
        REACTION_LIFETIME_MS,
      );
      return;
    }
    const map = new CanvasTexture(drawPill(item));
    map.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(new SpriteMaterial({ map, depthTest: false }));
    // fora da tela até o primeiro quadro
    sprite.scale.set(0, 0, 1);
    this.sprites.set(item.id, { sprite, item });
    this.overlay.scene.add(sprite);
    this.overlay.start();
  }

  clear(): void {
    this.queue.clear();
    this.items.set([]);
    this.sweep([]);
    this.overlay?.stop();
    this.overlay?.redraw();
  }

  private frame(now: number, width: number, height: number): boolean {
    this.sweep(this.queue.tick(now));
    const pillHeight = Math.min(Math.max(height * 0.08, 48), 112);
    for (const { sprite, item } of this.sprites.values()) {
      const pill = sprite.material.map!.image as HTMLCanvasElement;
      const pillWidth = pillHeight * (pill.width / pill.height);
      const progress = (now - item.bornAt) / REACTION_LIFETIME_MS;
      const rise = item.positive ? progress : 1 - progress;
      sprite.scale.set(pillWidth, pillHeight, 1);
      sprite.position.set(
        pillCenterX(item.x, width, pillWidth),
        pillHeight / 2 + rise * (height - pillHeight),
        0,
      );
    }
    return this.sprites.size > 0;
  }

  /** Descarta textura e material de quem não está mais vivo. */
  private sweep(alive: FlyingReaction[]): void {
    const keep = new Set(alive.map((item) => item.id));
    for (const [id, { sprite }] of this.sprites) {
      if (keep.has(id)) continue;
      // a geometria do Sprite é única e compartilhada pelo three.js: não se descarta
      sprite.material.map?.dispose();
      sprite.material.dispose();
      sprite.removeFromParent();
      this.sprites.delete(id);
    }
  }
}

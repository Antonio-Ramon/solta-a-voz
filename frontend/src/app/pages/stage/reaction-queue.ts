export const REACTION_LIFETIME_MS = 3000;
export const MAX_REACTIONS_ON_SCREEN = 40;

export interface FlyingReaction {
  id: number;
  emoji: string;
  guestName: string;
  positive: boolean;
  /** Posição horizontal em [0, 1). */
  x: number;
  bornAt: number;
}

/** Decide o que está vivo na tela; não sabe desenhar. */
export class ReactionQueue {
  private alive: FlyingReaction[] = [];
  private nextId = 0;

  constructor(private readonly max: number) {}

  add(
    reaction: Pick<FlyingReaction, 'guestName' | 'emoji' | 'positive'>,
    now: number,
  ): FlyingReaction | null {
    if (this.alive.length >= this.max) return null;
    const { guestName, emoji, positive } = reaction;
    const item = {
      id: this.nextId++,
      guestName,
      emoji,
      positive,
      x: Math.random(),
      bornAt: now,
    };
    this.alive.push(item);
    return item;
  }

  tick(now: number): FlyingReaction[] {
    this.alive = this.alive.filter((item) => now - item.bornAt < REACTION_LIFETIME_MS);
    return [...this.alive];
  }

  clear(): void {
    this.alive = [];
  }
}

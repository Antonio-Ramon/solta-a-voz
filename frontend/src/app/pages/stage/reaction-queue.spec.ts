import { MAX_REACTIONS_ON_SCREEN, REACTION_LIFETIME_MS, ReactionQueue } from './reaction-queue';

const reaction = { guestName: 'Ana', emoji: '👏', positive: true };

describe('ReactionQueue', () => {
  it('usa 3 s de vida e no máximo 40 na tela', () => {
    expect(REACTION_LIFETIME_MS).toBe(3000);
    expect(MAX_REACTIONS_ON_SCREEN).toBe(40);
  });

  it('add devolve o item com x em [0, 1), nascimento e ids distintos', () => {
    const queue = new ReactionQueue(2);
    const first = queue.add(reaction, 100)!;
    const second = queue.add(reaction, 100)!;
    expect(first).toMatchObject({ ...reaction, bornAt: 100 });
    expect(first.x).toBeGreaterThanOrEqual(0);
    expect(first.x).toBeLessThan(1);
    expect(second.id).not.toBe(first.id);
  });

  it('cheia, add devolve null; vaga aberta volta a aceitar', () => {
    const queue = new ReactionQueue(MAX_REACTIONS_ON_SCREEN);
    for (let i = 0; i < 40; i++) expect(queue.add(reaction, 0)).not.toBeNull();
    expect(queue.add(reaction, 0)).toBeNull();
    queue.tick(3000);
    expect(queue.add(reaction, 3000)).not.toBeNull();
  });

  it('tick mantém antes de 3 s e remove aos 3 s', () => {
    const queue = new ReactionQueue(5);
    const item = queue.add(reaction, 1000)!;
    expect(queue.tick(3999)).toEqual([item]);
    expect(queue.tick(4000)).toEqual([]);
  });

  it('clear esvazia', () => {
    const queue = new ReactionQueue(5);
    queue.add(reaction, 0);
    queue.clear();
    expect(queue.tick(0)).toEqual([]);
  });
});

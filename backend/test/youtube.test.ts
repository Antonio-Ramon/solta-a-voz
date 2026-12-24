import { describe, expect, it } from 'vitest';
import { createYouTube, parseVideoId } from '../src/youtube.js';

const ID = 'dQw4w9WgXcQ';

describe('parseVideoId', () => {
  it.each([
    ID,
    `  ${ID}  `,
    `https://www.youtube.com/watch?v=${ID}&t=10`,
    `https://youtu.be/${ID}?si=x`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com/shorts/${ID}`,
  ])('aceita %s', (input) => {
    expect(parseVideoId(input)).toBe(ID);
  });

  it.each(['', 'abc', 'https://vimeo.com/123', `https://vimeo.com/watch?v=${ID}`])(
    'recusa "%s"',
    (input) => {
      expect(parseVideoId(input)).toBeNull();
    },
  );
});

describe('lookup', () => {
  const lookup = (fake: () => Promise<Response>) =>
    createYouTube({ fetch: fake }).lookup(ID);
  const answer = (status: number, body: unknown = {}) => async () =>
    new Response(JSON.stringify(body), { status });

  it('devolve a música quando o oEmbed aceita', async () => {
    expect(await lookup(answer(200, { title: 'T', author_name: 'C' }))).toEqual({
      ok: true,
      song: { videoId: ID, title: 'T', channel: 'C' },
    });
  });

  it('401 é incorporação bloqueada', async () => {
    expect(await lookup(answer(401))).toEqual({ ok: false, reason: 'video_not_embeddable' });
  });

  it.each([
    ['404', answer(404)],
    ['200 sem título', answer(200, { author_name: 'C' })],
    ['200 sem canal', answer(200, { title: 'T' })],
    ['200 que não é JSON', async () => new Response('<html>')],
    ['fetch que rejeita', () => Promise.reject(new Error('rede'))],
  ])('%s é vídeo indisponível', async (_name, fake) => {
    expect(await lookup(fake)).toEqual({ ok: false, reason: 'video_unavailable' });
  });
});

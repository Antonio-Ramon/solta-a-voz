import type { SearchResult, Song } from '@solta-a-voz/shared';
import { Innertube, YTNodes } from 'youtubei.js';

export type VideoLookup =
  | { ok: true; song: Song }
  | { ok: false; reason: 'video_unavailable' | 'video_not_embeddable' };

/** Único ponto que conhece o `youtubei.js`, para poder trocar pela API oficial. */
export interface YouTube {
  search(query: string): Promise<SearchResult[]>;
  lookup(videoId: string): Promise<VideoLookup>;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_RESULTS = 20;
const SEARCH_TIMEOUT_MS = 10_000;

/** O `youtubei.js` não tem prazo próprio; sem isto a requisição HTTP fica pendurada. */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Tempo esgotado na busca do YouTube')), ms);
  });
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}

/** Aceita o id puro ou um link do YouTube (watch, youtu.be, shorts). */
export function parseVideoId(input: string): string | null {
  const text = input.trim();
  if (VIDEO_ID.test(text)) return text;
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null | undefined;
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com') {
    id = url.pathname === '/watch' ? url.searchParams.get('v') : /^\/shorts\/([^/]+)/.exec(url.pathname)?.[1];
  }
  return id && VIDEO_ID.test(id) ? id : null;
}

export function createYouTube(deps: { fetch?: typeof fetch } = {}): YouTube {
  const request = deps.fetch ?? fetch;
  let client: Promise<Innertube> | undefined;

  // Instância única, criada sob demanda; se a criação falhar, a próxima busca tenta de novo.
  const innertube = () =>
    (client ??= Innertube.create().catch((error: unknown) => {
      client = undefined;
      throw error;
    }));

  return {
    async search(query) {
      const { results } = await withTimeout(
        innertube().then((yt) => yt.search(`${query} karaoke`, { type: 'video' })),
        SEARCH_TIMEOUT_MS,
      );
      return results
        .filterType(YTNodes.Video)
        .filter((video) => VIDEO_ID.test(video.video_id))
        .slice(0, MAX_RESULTS)
        .map((video) => ({
          videoId: video.video_id,
          title: video.title.toString(),
          channel: video.author.name,
          durationLabel: video.length_text?.toString() ?? null,
        }));
    },

    // oEmbed: 200 aceita incorporação, 401 bloqueia, o resto é indisponível.
    async lookup(videoId) {
      const unavailable = { ok: false, reason: 'video_unavailable' } as const;
      const watch = `https://www.youtube.com/watch?v=${videoId}`;
      try {
        const res = await request(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(watch)}&format=json`,
          { signal: AbortSignal.timeout(5000) },
        );
        if (res.status === 401) return { ok: false, reason: 'video_not_embeddable' };
        if (res.status !== 200) return unavailable;
        const { title, author_name: channel } = (await res.json()) as Record<string, unknown>;
        if (typeof title !== 'string' || typeof channel !== 'string') return unavailable;
        return { ok: true, song: { videoId, title, channel } };
      } catch {
        return unavailable;
      }
    },
  };
}

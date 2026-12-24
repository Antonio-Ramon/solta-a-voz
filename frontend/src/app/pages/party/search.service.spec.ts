import { TestBed } from '@angular/core/testing';
import { SearchService } from './search.service';

const respond = (ok: boolean, body: unknown) =>
  vi.fn().mockResolvedValue({ ok, json: () => Promise.resolve(body) });

describe('SearchService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('chama GET /api/search com o texto codificado', async () => {
    const results = [{ videoId: 'abc', title: 'T', channel: 'C', durationLabel: '3:00' }];
    const fetch = respond(true, results);
    vi.stubGlobal('fetch', fetch);
    await expect(TestBed.inject(SearchService).search('a & b')).resolves.toEqual(results);
    expect(fetch).toHaveBeenCalledWith('/api/search?q=a%20%26%20b');
  });

  it('rejeita quando a resposta não é 2xx', async () => {
    vi.stubGlobal('fetch', respond(false, { error: 'search_failed' }));
    await expect(TestBed.inject(SearchService).search('x')).rejects.toThrow();
  });
});

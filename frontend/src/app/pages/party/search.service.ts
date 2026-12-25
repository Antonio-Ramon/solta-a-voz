import { Injectable } from '@angular/core';
import type { SearchResult } from '@solta-a-voz/shared';

@Injectable({ providedIn: 'root' })
export class SearchService {
  async search(query: string): Promise<SearchResult[]> {
    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
    if (!response.ok) throw new Error(`Busca falhou: ${response.status}`);
    return (await response.json()) as SearchResult[];
  }
}

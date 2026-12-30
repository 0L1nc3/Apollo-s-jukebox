import { LRCLIBProvider } from './lrclib-provider';
import { LyricsQuery } from '../../../interfaces/lyrics-provider.interface';

const query: LyricsQuery = {
  artist: 'Queen',
  title: 'Bohemian Rhapsody',
  mode: 'original',
};

interface MockRoutes {
  getRecord?: unknown;
  getOk?: boolean;
  searchBodies?: unknown[];
  onSearch?: (url: string, index: number) => unknown;
}

function mockFetch(routes: MockRoutes): {
  searchCalls: string[];
  getCalls: string[];
} {
  const searchCalls: string[] = [];
  const getCalls: string[] = [];
  let searchIdx = 0;
  const spy = jasmine.createSpy('fetch').and.callFake(async (input: string) => {
    if (input.includes('/api/get')) {
      getCalls.push(input);
      return { ok: routes.getOk ?? true, json: async () => routes.getRecord };
    }
    if (input.includes('/api/search')) {
      searchCalls.push(input);
      const body = routes.onSearch
        ? routes.onSearch(input, searchIdx)
        : routes.searchBodies?.[searchIdx] ?? [];
      searchIdx += 1;
      return { ok: true, json: async () => body };
    }
    return { ok: false, json: async () => null };
  });
  globalThis.fetch = spy as unknown as typeof fetch;
  return { searchCalls, getCalls };
}

const syncRecord = {
  id: 1,
  trackName: 'Bohemian Rhapsody',
  artistName: 'Queen',
  syncedLyrics: '[00:01.00]Is this the real life?\n[00:05.00]Is this just fantasy?',
};

describe('LRCLIBProvider', () => {
  let provider: LRCLIBProvider;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    provider = new LRCLIBProvider();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('returns synced lyrics when /api/get succeeds', async () => {
    const { searchCalls } = mockFetch({ getRecord: syncRecord });
    const result = await provider.fetchLyrics(query);
    expect(result?.raw).toContain('real life');
    expect(result?.timings).toHaveSize(2);
    expect(result?.timings[0].time).toBeCloseTo(1, 3);
    expect(result?.source).toContain('sincronizada');
    expect(searchCalls).toHaveSize(0);
  });

  it('discards an instrumental record and falls back to search', async () => {
    const { searchCalls } = mockFetch({
      getRecord: {
        id: 2,
        trackName: 'Bohemian Rhapsody',
        artistName: 'Queen',
        instrumental: true,
      },
      searchBodies: [[syncRecord]],
    });
    const result = await provider.fetchLyrics(query);
    expect(result?.timings).toHaveSize(2);
    expect(searchCalls).toHaveSize(1);
  });

  it('discards romanized records and searches for alternatives', async () => {
    mockFetch({
      getRecord: {
        id: 3,
        trackName: 'Bohemian Rhapsody (Romantized)',
        artistName: 'Queen',
        plainLyrics: 'no valid',
      },
      searchBodies: [
        [
          {
            id: 4,
            trackName: 'Bohemian Rhapsody',
            artistName: 'Queen',
            plainLyrics: 'letras validas',
          },
        ],
      ],
    });
    const result = await provider.fetchLyrics(query);
    expect(result?.raw).toBe('letras validas');
    expect(result?.timings).toHaveSize(0);
  });

  it('picks the record with exact title and artist from search', async () => {
    mockFetch({
      searchBodies: [
        [
          {
            id: 9,
            trackName: 'Otra Canción',
            artistName: 'Queen',
            syncedLyrics: '[00:01]incorrecto',
          },
          { ...syncRecord, syncedLyrics: '[00:03]correcto' },
        ],
      ],
    });
    const result = await provider.fetchLyrics(query);
    expect(result?.timings).toHaveSize(1);
    expect(result?.timings[0].text).toBe('correcto');
  });

  it('penalizes the - single / - ep suffix when scoring', async () => {
    mockFetch({
      getOk: false,
      searchBodies: [
        [
          {
            id: 20,
            trackName: 'Bohemian Rhapsody',
            artistName: 'Queen',
            albumName: 'A Night - Single',
            syncedLyrics: '[00:01]de single',
          },
          {
            id: 21,
            trackName: 'Bohemian Rhapsody',
            artistName: 'Queen',
            albumName: 'A Night at the Opera',
            syncedLyrics: '[00:01]de album',
          },
        ],
      ],
    });
    const result = await provider.fetchLyrics({
      ...query,
      album: 'A Night at the Opera',
    });
    expect(result?.timings[0].text).toBe('de album');
  });

  it('rewards duration match', async () => {
    mockFetch({
      searchBodies: [
        [
          {
            id: 30,
            trackName: 'Bohemian Rhapsody',
            artistName: 'Queen',
            duration: 30,
            syncedLyrics: '[00:01]corta',
          },
          {
            id: 31,
            trackName: 'Bohemian Rhapsody',
            artistName: 'Queen',
            duration: 151,
            syncedLyrics: '[00:01]larga',
          },
        ],
      ],
    });
    const result = await provider.fetchLyrics({ ...query, duration: 150 });
    expect(result?.timings[0].text).toBe('larga');
  });

  it('uses the file name as fallback when parsing changes', async () => {
    const { searchCalls } = mockFetch({
      getOk: false,
      searchBodies: [
        [],
        [
          {
            id: 40,
            trackName: 'TrueTitle',
            artistName: 'RealArtist',
            plainLyrics: 'del archivo',
          },
        ],
      ],
    });
    const result = await provider.fetchLyrics({
      ...query,
      fileName: 'RealArtist - TrueTitle.mp3',
    });
    expect(result?.raw).toBe('del archivo');
    expect(searchCalls).toHaveSize(2);
    const second = new URL(searchCalls[1]);
    expect(second.searchParams.get('artist_name')).toBe('RealArtist');
    expect(second.searchParams.get('track_name')).toBe('TrueTitle');
  });

  it('returns null if nothing is found', async () => {
    mockFetch({ getOk: false, searchBodies: [[]] });
    expect(await provider.fetchLyrics(query)).toBeNull();
  });

  it('returns null if the request fails', async () => {
    const spy = jasmine
      .createSpy<typeof fetch>('fetch')
      .and.callFake(() => Promise.reject(new Error('network')));
    globalThis.fetch = spy as unknown as typeof fetch;
    expect(await provider.fetchLyrics(query)).toBeNull();
  });

  it('fetchCandidates deduplicates and filters romanized/instrumental', async () => {
    const rec = {
      id: 1,
      trackName: 'T',
      artistName: 'A',
      albumName: 'Alb',
      syncedLyrics: '[00:01.00]hola',
      duration: 120,
    };
    const romanized = { id: 2, trackName: 'T (Romantized)', artistName: 'A', syncedLyrics: '[00:01.00]romaji' };
    const instrumental = { id: 3, trackName: 'T', artistName: 'A', instrumental: true, plainLyrics: '' };
    mockFetch({
      getRecord: rec,
      searchBodies: [[rec, romanized, instrumental]],
    });
    const res = await provider.fetchCandidates({ artist: 'A', title: 'T', album: 'Alb', mode: 'original' as any });
    expect(res.length).toBeGreaterThan(0);
    expect(res.some((r) => r.preview.includes('romaji'))).toBeFalse();
  });

  it('fetchCandidates returns [] on error', async () => {
    const spy = jasmine
      .createSpy<typeof fetch>('fetch')
      .and.callFake(() => Promise.reject(new Error('boom')));
    globalThis.fetch = spy as unknown as typeof fetch;
    const res = await provider.fetchCandidates({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res).toEqual([]);
  });
});

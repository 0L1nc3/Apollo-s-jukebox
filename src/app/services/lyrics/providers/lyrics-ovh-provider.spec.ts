import { LyricsOvhProvider } from './lyrics-ovh-provider';
import { LyricsQuery } from '../../../interfaces/lyrics-provider.interface';

function fakeResponse(init: { ok?: boolean; body?: unknown }): Partial<Response> {
  return {
    ok: init.ok ?? true,
    status: init.ok === false ? 404 : 200,
    json: async () => init.body,
  } as Partial<Response>;
}

function stubFetch(impl: (input: string) => Promise<Partial<Response>>): {
  calls: string[];
} {
  const calls: string[] = [];
  const spy = jasmine.createSpy('fetch').and.callFake(async (input: string) => {
    calls.push(input);
    return impl(input);
  });
  globalThis.fetch = spy as unknown as typeof fetch;
  return { calls };
}

const query: LyricsQuery = {
  artist: 'AC/DC',
  title: 'Back in Black',
  mode: 'original',
};

describe('LyricsOvhProvider', () => {
  let provider: LyricsOvhProvider;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    provider = new LyricsOvhProvider();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('devuelve letras cuando la respuesta trae contenido', async () => {
    const { calls } = stubFetch(async () =>
      fakeResponse({ body: { lyrics: 'Back in black, I hit the sack' } }),
    );
    const result = await provider.fetchLyrics(query);
    expect(result).toEqual({
      raw: 'Back in black, I hit the sack',
      timings: [],
      source: 'lyrics.ovh',
    });
    expect(calls[0]).toContain('/v1/AC%2FDC/Back%20in%20Black');
  });

  it('devuelve null cuando la respuesta no tiene letras', async () => {
    stubFetch(async () => fakeResponse({ body: { lyrics: 'sí' } }));
    expect(await provider.fetchLyrics(query)).toBeNull();
  });

  it('devuelve null cuando el cuerpo está vacío', async () => {
    stubFetch(async () => fakeResponse({ body: {} }));
    expect(await provider.fetchLyrics(query)).toBeNull();
  });

  it('devuelve null cuando el HTTP no es ok', async () => {
    stubFetch(async () => fakeResponse({ ok: false, body: null }));
    expect(await provider.fetchLyrics(query)).toBeNull();
  });

  it('devuelve null si la petición falla', async () => {
    stubFetch(async () => {
      throw new Error('network');
    });
    expect(await provider.fetchLyrics(query)).toBeNull();
  });
});
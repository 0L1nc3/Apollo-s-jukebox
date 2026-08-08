import { GoogleGtxProvider } from './google-gtx-provider';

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

function fakeResponse(ok: boolean, body: unknown): Partial<Response> {
  return { ok, json: async () => body };
}

describe('GoogleGtxProvider', () => {
  let provider: GoogleGtxProvider;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    provider = new GoogleGtxProvider();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('concatena los segmentos traducidos', async () => {
    const { calls } = stubFetch(async () =>
      fakeResponse(true, [
        [
          ['Hola', 'Hello', null, null],
          [' mundo', ' world', null, null],
        ],
        null,
        'es',
      ]),
    );
    const result = await provider.translate('Hello world', 'es');
    expect(result).toBe('Hola mundo');
    expect(calls[0]).toContain('translate.googleapis.com');
  });

  it('devuelve null si el cuerpo no es la forma esperada', async () => {
    stubFetch(async () => fakeResponse(true, { error: true }));
    expect(await provider.translate('x', 'es')).toBeNull();
  });

  it('devuelve null con HTTP no ok', async () => {
    stubFetch(async () => fakeResponse(false, null));
    expect(await provider.translate('x', 'es')).toBeNull();
  });

  it('devuelve null si la traducción queda vacía', async () => {
    stubFetch(async () =>
      fakeResponse(true, [
        [
          ['', '', null, null],
          ['', '', null, null],
        ],
      ]),
    );
    expect(await provider.translate('x', 'es')).toBeNull();
  });

  it('devuelve null si la petición falla', async () => {
    stubFetch(async () => {
      throw new Error('network');
    });
    expect(await provider.translate('x', 'es')).toBeNull();
  });
});
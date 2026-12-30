import { EdgeTranslateProvider } from './edge-translate-provider';

interface FetchCall {
  input: string;
  init?: RequestInit;
}

function stubFetch(impl: (input: string) => Promise<Partial<Response>>): {
  calls: FetchCall[];
} {
  const calls: FetchCall[] = [];
  const spy = jasmine.createSpy('fetch').and.callFake(
    async (input: string, init?: RequestInit) => {
      calls.push({ input, init });
      return impl(input);
    },
  );
  globalThis.fetch = spy as unknown as typeof fetch;
  return { calls };
}

function textResponse(text: string): Partial<Response> {
  return { ok: true, text: async () => text };
}

function authThenTranslate(translated: unknown) {
  return stubFetch(async (input) => {
    if (input.includes('/translate/auth')) return textResponse('tk-abc');
    return { ok: true, json: async () => translated };
  });
}

describe('EdgeTranslateProvider', () => {
  let provider: EdgeTranslateProvider;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    provider = new EdgeTranslateProvider();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('uses the auth token in the translation call', async () => {
    const { calls } = authThenTranslate([
      { translations: [{ text: 'Hola mundo' }] },
    ]);
    const result = await provider.translate('Hello world', 'es');
    expect(result).toBe('Hola mundo');
    const translateCall = calls.find((c) => !c.input.includes('/auth'));
    const headers = translateCall?.init?.headers as Record<string, string>;
    expect(headers?.['Authorization']).toBe('Bearer tk-abc');
  });

  it('returns null if authentication fails', async () => {
    stubFetch(async (input) => {
      if (input.includes('/translate/auth')) return { ok: false };
      return { ok: true, json: async () => null };
    });
    expect(await provider.translate('x', 'es')).toBeNull();
  });

  it('returns null if the token is empty', async () => {
    stubFetch(async (input) => {
      if (input.includes('/translate/auth')) return textResponse('   ');
      return { ok: true, json: async () => null };
    });
    expect(await provider.translate('x', 'es')).toBeNull();
  });

  it('returns null if translation responds not ok', async () => {
    stubFetch(async (input) => {
      if (input.includes('/translate/auth')) return textResponse('tk');
      return { ok: false };
    });
    expect(await provider.translate('x', 'es')).toBeNull();
  });

  it('returns null if the body has no translated text', async () => {
    authThenTranslate([{ translations: [] }]);
    expect(await provider.translate('x', 'es')).toBeNull();
  });

  it('returns null if the request fails', async () => {
    const spy = jasmine
      .createSpy<typeof fetch>('fetch')
      .and.callFake(() => Promise.reject(new Error('network')));
    globalThis.fetch = spy as unknown as typeof fetch;
    expect(await provider.translate('x', 'es')).toBeNull();
  });
});
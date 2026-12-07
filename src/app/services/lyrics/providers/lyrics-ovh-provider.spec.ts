import { TestBed } from '@angular/core/testing';
import { LyricsOvhProvider } from './lyrics-ovh-provider';

describe('LyricsOvhProvider', () => {
  let provider: LyricsOvhProvider;
  let fetchSpy: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [LyricsOvhProvider] });
    provider = TestBed.inject(LyricsOvhProvider);
    fetchSpy = spyOn(globalThis, 'fetch');
  });

  it('devuelve letras cuando API responde ok', async () => {
    fetchSpy.and.resolveTo({ ok: true, json: async () => ({ lyrics: 'line1\nline2\nline3\nline4' }) } as any);
    const res = await provider.fetchLyrics({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res?.raw).toContain('line1');
    expect(res?.source).toBe('lyrics.ovh');
  });

  it('devuelve null cuando response no ok', async () => {
    fetchSpy.and.resolveTo({ ok: false } as any);
    const res = await provider.fetchLyrics({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res).toBeNull();
  });

  it('devuelve null cuando lyrics cortas', async () => {
    fetchSpy.and.resolveTo({ ok: true, json: async () => ({ lyrics: 'hi' }) } as any);
    const res = await provider.fetchLyrics({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res).toBeNull();
  });

  it('devuelve null en error de red', async () => {
    fetchSpy.and.rejectWith(new Error('net'));
    const res = await provider.fetchLyrics({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res).toBeNull();
  });

  it('fetchCandidates mapea resultado', async () => {
    fetchSpy.and.resolveTo({ ok: true, json: async () => ({ lyrics: 'line1\nline2\nline3\nline4' }) } as any);
    const res = await provider.fetchCandidates({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res.length).toBe(1);
    expect(res[0].synced).toBeFalse();
  });

  it('fetchCandidates vacío cuando no hay resultado', async () => {
    fetchSpy.and.resolveTo({ ok: false } as any);
    const res = await provider.fetchCandidates({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res).toEqual([]);
  });
});

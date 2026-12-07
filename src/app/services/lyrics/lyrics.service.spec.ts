import { TestBed } from '@angular/core/testing';
import { LyricsService } from './lyrics.service';
import { LYRICS_PROVIDER, PREFERENCES_SERVICE } from '../../interfaces/tokens';

describe('LyricsService', () => {
  let service: LyricsService;
  let providerA: any;
  let providerB: any;

  beforeEach(() => {
    providerA = { fetchLyrics: jasmine.createSpy('a').and.resolveTo(null), fetchCandidates: jasmine.createSpy('ac').and.resolveTo([]) };
    providerB = { fetchLyrics: jasmine.createSpy('b').and.resolveTo({ raw: 'ok', timings: [], source: 'x' }), fetchCandidates: jasmine.createSpy('bc').and.resolveTo([{ result: { raw: 'ok', timings: [], source: 'x' }, synced: false, preview: 'ok' }]) };
    TestBed.configureTestingModule({
      providers: [
        LyricsService,
        { provide: LYRICS_PROVIDER, useValue: providerA, multi: true },
        { provide: LYRICS_PROVIDER, useValue: providerB, multi: true },
        { provide: PREFERENCES_SERVICE, useValue: { loadLanguage: () => 'es' } },
      ],
    });
    service = TestBed.inject(LyricsService);
  });

  it('parseLRC delega', () => {
    expect(service.parseLRC('[00:01.00]hola').length).toBe(1);
  });

  it('searchLyricsOnline usa fallback de providers y resuelve lang', async () => {
    const res = await service.searchLyricsOnline({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(providerA.fetchLyrics).toHaveBeenCalled();
    expect(res?.raw).toBe('ok');
    const arg = providerA.fetchLyrics.calls.mostRecent().args[0];
    expect(arg.lang).toBe('es');
  });

  it('searchLyricsOnline devuelve null si todos fallan', async () => {
    providerA.fetchLyrics.and.rejectWith(new Error('x'));
    providerB.fetchLyrics.and.resolveTo(null);
    const res = await service.searchLyricsOnline({ artist: 'A', title: 'T', lang: 'en', mode: 'original' as any });
    expect(res).toBeNull();
  });

  it('searchLyricsCandidates devuelve candidatos', async () => {
    const res = await service.searchLyricsCandidates({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res.length).toBe(1);
  });

  it('searchLyricsCandidates maneja error y sigue', async () => {
    providerA.fetchCandidates.and.rejectWith(new Error('x'));
    const res = await service.searchLyricsCandidates({ artist: 'A', title: 'T', mode: 'original' as any });
    expect(res.length).toBe(1);
  });
});

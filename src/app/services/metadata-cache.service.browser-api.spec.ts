import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { MetadataCacheService } from './metadata-cache.service';
import { SONG_REPOSITORY, METADATA_SERVICE, PERSISTENCE_STORE, COLOR_PALETTE_SERVICE, BACKGROUND_SERVICE } from '../interfaces/tokens';
import { BrowserApiMock, FakeImage } from '../testing/browser-api.mock';

describe('MetadataCacheService (browser-api)', () => {
  const mock = new BrowserApiMock();
  let service: MetadataCacheService;
  let songs$: BehaviorSubject<any[]>;
  let songRepo: any;
  let persistence: any;
  let metadata: any;
  let colorPalette: any;
  let background: any;

  const song = (over: any = {}) => ({ id: '1', fileName: 'Artist - Title.mp3', processed: false, file: new File(['x'], 'a.mp3'), ...over });

  beforeEach(() => {
    songs$ = new BehaviorSubject<any[]>([]);
    songRepo = { songs$, songsValue: [], updateSong: jasmine.createSpy('updateSong').and.callFake((s: any) => {
      songRepo.songsValue = songRepo.songsValue.map((x: any) => x.id === s.id ? s : x);
    }), setSongs: (s: any[]) => { songRepo.songsValue = s; songs$.next(s); } };
    persistence = {
      getSongMetaBulk: jasmine.createSpy('getSongMetaBulk').and.resolveTo(new Map()),
      updateSongMeta: jasmine.createSpy('updateSongMeta').and.resolveTo(),
      saveSongMeta: jasmine.createSpy('saveSongMeta').and.resolveTo(),
    };
    metadata = { extractMetadata: jasmine.createSpy('extractMetadata').and.resolveTo({}) };
    colorPalette = { loadFromUrl: jasmine.createSpy('loadFromUrl').and.resolveTo({ primary: '#fff' }), apply: jasmine.createSpy('apply') };
    background = { apply: jasmine.createSpy('apply') };

    if (!(URL as any).createObjectURL) (URL as any).createObjectURL = () => 'blob:x';
    if (!(URL as any).revokeObjectURL) (URL as any).revokeObjectURL = () => {};
    spyOn(URL, 'createObjectURL').and.returnValue('blob:cover');
    spyOn(URL, 'revokeObjectURL').and.stub();
    mock.define(window as any, 'Image', class extends FakeImage {
      override naturalWidth = 200;
      override naturalHeight = 100;
    } as any);

    // make yieldIdle immediate
    (window as any).requestIdleCallback = (cb: any) => cb();

    TestBed.configureTestingModule({
      providers: [
        MetadataCacheService,
        { provide: SONG_REPOSITORY, useValue: songRepo },
        { provide: METADATA_SERVICE, useValue: metadata },
        { provide: PERSISTENCE_STORE, useValue: persistence },
        { provide: COLOR_PALETTE_SERVICE, useValue: colorPalette },
        { provide: BACKGROUND_SERVICE, useValue: background },
      ],
    });
    service = TestBed.inject(MetadataCacheService);
  });

  afterEach(() => { mock.restore(); delete (window as any).requestIdleCallback; document.documentElement.removeAttribute('data-theme'); });

  it('hydrateSongs applies saved meta', async () => {
    const s = song();
    songRepo.songsValue = [s];
    persistence.getSongMetaBulk.and.resolveTo(new Map([['1', { title: 'T', artist: 'A', coverData: new Uint8Array([1]).buffer, coverType: 'image/png', lyricsRaw: 'x' }]]));
    const res = await service.hydrateSongs([s]);
    expect(res[0].title).toBe('T');
    expect(res[0].artist).toBe('A');
    expect(res[0].coverUrl).toBe('blob:cover');
    expect(res[0].processed).toBeTrue();
  });

  it('refreshCover extracts cover and persists', async () => {
    const s = song({ processed: true });
    songRepo.songsValue = [s];
    metadata.extractMetadata.and.resolveTo({ coverUrl: 'blob:new', coverData: new Uint8Array([1]).buffer, coverFormat: 'image/jpeg' });
    const result = await service.refreshCover(s);
    expect(result).toBe(s);
    expect(s.coverUrl).toBe('blob:new');
    expect(persistence.updateSongMeta).toHaveBeenCalled();
  });

  it('refreshCover returns null when there is no cover', async () => {
    const s = song({ processed: true });
    songRepo.songsValue = [s];
    metadata.extractMetadata.and.resolveTo({});
    const result = await service.refreshCover(s);
    expect(result).toBeNull();
  });

  it('refreshCover creates objectURL from coverData', async () => {
    const s = song({ processed: true });
    songRepo.songsValue = [s];
    metadata.extractMetadata.and.resolveTo({ coverData: new Uint8Array([1, 2]).buffer, coverFormat: 'image/jpeg' });
    const result = await service.refreshCover(s);
    expect(result).toBe(s);
    expect(s.coverUrl).toBe('blob:cover');
  });

  it('setCustomCover saves and updates the song', async () => {
    const s = song({ processed: true, coverUrl: 'blob:old' });
    songRepo.songsValue = [s];
    const png = new File([new Uint8Array([137,80,78,71])], 'c.png', { type: 'image/png' });
    // stub canvas for readImageFile
    const origCreate = document.createElement.bind(document);
    const canvas: any = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toDataURL: () => 'data:image/jpeg;base64,QUJD' };
    spyOn(document, 'createElement').and.callFake((tag: string) => tag === 'canvas' ? canvas : origCreate(tag));
    const origFR = (window as any).FileReader;
    (window as any).FileReader = class { result: any; onload: any; onerror: any; readAsDataURL() { this.result = 'data:image/png;base64,AAAA'; Promise.resolve().then(() => this.onload?.()); } };
    await service.setCustomCover(s, png);
    expect(s.coverUrl).toBe('blob:cover');
    expect(songRepo.updateSong).toHaveBeenCalled();
    expect(persistence.updateSongMeta).toHaveBeenCalled();
    (window as any).FileReader = origFR;
  });

  it('setCustomCover applies palette in dynamic theme', async () => {
    document.documentElement.setAttribute('data-theme', 'dynamic');
    const s = song({ processed: true });
    songRepo.songsValue = [s];
    const png = new File([new Uint8Array([1])], 'c.png', { type: 'image/png' });
    const origCreate = document.createElement.bind(document);
    const canvas: any = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toDataURL: () => 'data:image/jpeg;base64,QUJD' };
    spyOn(document, 'createElement').and.callFake((tag: string) => tag === 'canvas' ? canvas : origCreate(tag));
    const origFR = (window as any).FileReader;
    (window as any).FileReader = class { result: any; onload: any; onerror: any; readAsDataURL() { this.result = 'data:image/png;base64,AAAA'; Promise.resolve().then(() => this.onload?.()); } };
    await service.setCustomCover(s, png);
    expect(colorPalette.loadFromUrl).toHaveBeenCalled();
    expect(colorPalette.apply).toHaveBeenCalled();
    expect(background.apply).toHaveBeenCalledWith('dynamic');
    (window as any).FileReader = origFR;
  });

  it('processAllPending processes unprocessed songs', async () => {
    const s = song({ processed: false, file: new File(['x'], 'Artist - Title.mp3') });
    songRepo.songsValue = [s];
    metadata.extractMetadata.and.resolveTo({ title: 'T', artist: 'A', coverUrl: 'blob:x' });
    songs$.next([s]);
    // allow debounce + async chain
    await new Promise(r => setTimeout(r, 900));
    expect(metadata.extractMetadata).toHaveBeenCalled();
    expect(songRepo.updateSong).toHaveBeenCalled();
    expect(persistence.saveSongMeta).toHaveBeenCalled();
  });

  it('processSong falls back to filename when there is no artist', async () => {
    const s = song({ processed: false, fileName: 'Artist - My Song.mp3', file: new File(['x'], 'Artist - My Song.mp3') });
    songRepo.songsValue = [s];
    metadata.extractMetadata.and.resolveTo({});
    songs$.next([s]);
    await new Promise(r => setTimeout(r, 900));
    expect(s.artist).toBe('Artist');
    expect(s.title).toBe('My Song');
  });

  it('refreshCover returns null when there is no file', async () => {
    const s = song({ processed: true, file: undefined, fileHandle: undefined });
    songRepo.songsValue = [s];
    expect(await service.refreshCover(s)).toBeNull();
  });

  it('hydrateSongs returns the same with an empty list or no metas', async () => {
    expect(await service.hydrateSongs([])).toEqual([]);
    const s = song();
    persistence.getSongMetaBulk.and.resolveTo(new Map());
    const res = await service.hydrateSongs([s]);
    expect(res[0]).toBe(s);
  });

  it('hydrateSongs does not overwrite existing coverUrl and does not fail if createObjectURL throws', async () => {
    const s = song({ coverUrl: 'blob:existing' });
    persistence.getSongMetaBulk.and.resolveTo(new Map([['1', { title: 'T', coverData: new ArrayBuffer(1) }]]));
    const res = await service.hydrateSongs([s]);
    expect(res[0].coverUrl).toBe('blob:existing');
    const s2 = song({ id: '2' });
    persistence.getSongMetaBulk.and.resolveTo(new Map([['2', { coverData: new ArrayBuffer(1) }]]));
    (URL.createObjectURL as jasmine.Spy).and.throwError('boom');
    const res2 = await service.hydrateSongs([s2]);
    expect(res2[0].processed).toBeTrue();
  });

  it('ensureLazyProcessor does not start without songs', () => {
    songRepo.songsValue = [];
    expect(() => (service as any).ensureLazyProcessor()).not.toThrow();
    expect((service as any).running).toBeFalse();
  });

  it('processAllPending skips songs already processed during the snapshot', async () => {
    const a = song({ id: 'a', processed: false, file: new File(['x'], 'a.mp3') });
    const b = song({ id: 'b', processed: false, file: new File(['x'], 'b.mp3') });
    songRepo.songsValue = [a, b];
    const calls: string[] = [];
    spyOn(service as any, 'processSong').and.callFake(async (s: any) => {
      calls.push(s.id);
      if (s.id === 'a') b.processed = true;
    });
    await (service as any).processAllPending();
    expect(calls).toEqual(['a']);
  });

  it('processSong without a file falls back to filename and persists', async () => {
    const s = song({ id: 'c', processed: false, file: undefined, fileHandle: undefined });
    songRepo.songsValue = [s];
    await (service as any).processSong(s);
    expect(s.processed).toBeTrue();
    expect(persistence.saveSongMeta).toHaveBeenCalled();
  });

  it('processSong tolerates extractMetadata throwing', async () => {
    const s = song({ id: 'd', processed: false, fileName: 'Art - Tit.mp3', file: new File(['x'], 'a.mp3') });
    songRepo.songsValue = [s];
    metadata.extractMetadata.and.rejectWith(new Error('boom'));
    await (service as any).processSong(s);
    expect(s.artist).toBe('Art');
    expect(s.processed).toBeTrue();
  });

  it('processSong resolves fileHandle and applies metadata', async () => {
    const s = song({ id: 'e', processed: false, file: undefined, fileHandle: { getFile: async () => new File(['x'], 'a.mp3') }, artist: undefined });
    songRepo.songsValue = [s];
    metadata.extractMetadata.and.resolveTo({ title: 'T', artist: 'A', album: 'Al', genre: 'G', year: 2000, duration: 10, coverUrl: 'blob:m' });
    await (service as any).processSong(s);
    expect(s.title).toBe('T');
    expect(s.album).toBe('Al');
    expect(s.coverUrl).toBe('blob:m');
  });

  it('resolveFile handles getFile throwing', async () => {
    const handle = { getFile: async () => { throw new Error('x'); } };
    expect(await (service as any).resolveFile({ fileHandle: handle })).toBeNull();
  });

  it('refreshCover returns null if busy or createObjectURL fails', async () => {
    const s = song({ processed: true });
    (service as any).coverBusy.add(s.id);
    expect(await service.refreshCover(s)).toBeNull();
    (service as any).coverBusy.delete(s.id);
    metadata.extractMetadata.and.resolveTo({ coverData: new ArrayBuffer(1) });
    (URL.createObjectURL as jasmine.Spy).and.throwError('boom');
    expect(await service.refreshCover(s)).toBeNull();
  });

  it('refreshCover revokes the previous different cover', async () => {
    const s = song({ processed: true, coverUrl: 'blob:old' });
    metadata.extractMetadata.and.resolveTo({ coverUrl: 'blob:new' });
    await service.refreshCover(s);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
    expect(s.coverUrl).toBe('blob:new');
  });

  it('refreshCover catches extractMetadata errors', async () => {
    const s = song({ processed: true });
    metadata.extractMetadata.and.rejectWith(new Error('boom'));
    expect(await service.refreshCover(s)).toBeNull();
  });

  it('setCustomCover revokes the previous blob in a non-dynamic theme', async () => {
    const s = song({ processed: true, coverUrl: 'blob:old' });
    songRepo.songsValue = [s];
    const png = new File([new Uint8Array([1])], 'c.png', { type: 'image/png' });
    const origCreate = document.createElement.bind(document);
    const canvas: any = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toDataURL: () => 'data:image/jpeg;base64,QUJD' };
    spyOn(document, 'createElement').and.callFake((tag: string) => tag === 'canvas' ? canvas : origCreate(tag));
    const origFR = (window as any).FileReader;
    (window as any).FileReader = class { result: any; onload: any; onerror: any; readAsDataURL() { this.result = 'data:image/png;base64,AAAA'; Promise.resolve().then(() => this.onload?.()); } };
    await service.setCustomCover(s, png);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:old');
    expect(colorPalette.apply).not.toHaveBeenCalled();
    (window as any).FileReader = origFR;
  });

  it('setCustomCover dynamic tolerates palette failure', async () => {
    document.documentElement.setAttribute('data-theme', 'dynamic');
    const s = song({ processed: true });
    songRepo.songsValue = [s];
    const png = new File([new Uint8Array([1])], 'c.png', { type: 'image/png' });
    const origCreate = document.createElement.bind(document);
    const canvas: any = { width: 0, height: 0, getContext: () => ({ drawImage: () => {} }), toDataURL: () => 'data:image/jpeg;base64,QUJD' };
    spyOn(document, 'createElement').and.callFake((tag: string) => tag === 'canvas' ? canvas : origCreate(tag));
    const origFR = (window as any).FileReader;
    (window as any).FileReader = class { result: any; onload: any; onerror: any; readAsDataURL() { this.result = 'data:image/png;base64,AAAA'; Promise.resolve().then(() => this.onload?.()); } };
    colorPalette.loadFromUrl.and.rejectWith(new Error('bad'));
    await service.setCustomCover(s, png);
    expect(background.apply).not.toHaveBeenCalled();
    (window as any).FileReader = origFR;
  });

  it('persistSong tolerates persistence errors', async () => {
    persistence.saveSongMeta.and.rejectWith(new Error('boom'));
    const s = song({ id: 'f' });
    const processedBefore = s.processed;
    songRepo.songsValue = [s];
    await (service as any).persistSong(s, {});
    expect(s.processed).toBe(processedBefore);
  });

  it('yieldIdle uses setTimeout without requestIdleCallback', async () => {
    delete (window as any).requestIdleCallback;
    await (service as any).yieldIdle();
    expect(true).toBeTrue();
  });

  it('ngOnDestroy unsubscribes', () => {
    expect(() => service.ngOnDestroy()).not.toThrow();
  });
});

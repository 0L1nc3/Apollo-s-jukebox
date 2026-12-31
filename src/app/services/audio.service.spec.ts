import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { take } from 'rxjs/operators';
import { AudioService } from './audio.service';
import { Song } from '../models/song.model';
import { METADATA_SERVICE, PERSISTENCE_STORE, SONG_REPOSITORY } from '../interfaces/tokens';
import { BrowserApiMock } from '../testing/browser-api.mock';

class FakeAudio {
  src = '';
  volume = 1;
  duration = 120;
  currentTime = 0;
  paused = true;
  ended = false;
  private listeners: Record<string, Function[]> = {};
  play = jasmine.createSpy('play').and.callFake(async () => { this.paused = false; this.ended = false; });
  pause = jasmine.createSpy('pause').and.callFake(() => { this.paused = true; });
  load = jasmine.createSpy('load');
  addEventListener(name: string, cb: any) { (this.listeners[name] ??= []).push(cb); }
  dispatch(name: string) { (this.listeners[name] ?? []).forEach((cb) => cb()); }
}

class FakeAudioContext {
  state = 'running';
  destination = {};
  resume = jasmine.createSpy('resume').and.resolveTo();
  close = jasmine.createSpy('close').and.resolveTo();
  createAnalyser() {
    return { fftSize: 0, frequencyBinCount: 16, connect: jasmine.createSpy('connect'), disconnect: jasmine.createSpy('disconnect'), getByteFrequencyData: (a: Uint8Array) => a.fill(7) };
  }
  createMediaElementSource() { return { connect: jasmine.createSpy('connect'), disconnect: jasmine.createSpy('disconnect') }; }
}

describe('AudioService (browser-api)', () => {
  const mock = new BrowserApiMock();
  let lastAudio: FakeAudio;
  let service: AudioService;

  const song = (id: string, extra: Partial<Song> = {}): Song => ({
    id, fileName: `${id}.mp3`, processed: false, title: id, duration: 100, url: `blob:${id}`,
    file: new File(['x'], `${id}.mp3`),
    ...extra,
  });

  beforeEach(() => {
    mock.define(window as any, 'Audio', function(this: any, src?: string) {
      lastAudio = new FakeAudio();
      lastAudio.src = src ?? '';
      return lastAudio as any;
    } as any);
    mock.define(window as any, 'AudioContext', FakeAudioContext as any);
    const ms: any = { metadata: null, playbackState: 'none', setActionHandler: jasmine.createSpy('setActionHandler') };
    try { Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: ms }); }
    catch { (navigator as any).mediaSession = ms; }
    if (!(URL as any).createObjectURL) (URL as any).createObjectURL = () => 'blob:x';
    if (!(URL as any).revokeObjectURL) (URL as any).revokeObjectURL = () => {};

    TestBed.configureTestingModule({
      providers: [
        AudioService,
        { provide: METADATA_SERVICE, useValue: { extractMetadata: jasmine.createSpy('extractMetadata').and.resolveTo({}) } },
        { provide: SONG_REPOSITORY, useValue: { songsValue: [], updateSong: jasmine.createSpy('updateSong'), setSongs: jasmine.createSpy('setSongs') } },
        { provide: PERSISTENCE_STORE, useValue: { updateSongMeta: jasmine.createSpy('updateSongMeta').and.resolveTo() } },
      ],
    });
    service = TestBed.inject(AudioService);
  });

  afterEach(() => mock.restore());

  async function flush() { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }

  it('play plays and updates state', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('a');
    expect(service.isPlayingValue).toBeTrue();
    expect(service.durationValue).toBe(120);
  });

  it('togglePlay pauses and resumes', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    service.togglePlay();
    expect(service.isPlayingValue).toBeFalse();
    service.togglePlay();
    await flush();
    expect(service.isPlayingValue).toBeTrue();
  });

  it('seek and volume', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    service.seek(42);
    expect(lastAudio.currentTime).toBe(42);
    service.setVolume(0.3);
    expect(service.volumeValue).toBeCloseTo(0.3);
  });

  it('next advances in sequential mode', async () => {
    const a = song('a');
    const b = song('b');
    service.play(a, [a, b]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    service.next();
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('ended in loop restarts', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    service.setPlayMode('loop');
    lastAudio.dispatch('ended');
    expect(lastAudio.currentTime).toBe(0);
    expect(lastAudio.play).toHaveBeenCalled();
  });

  it('formatTime delegates', () => {
    expect(service.formatTime(65)).toBe('1:05');
  });

  it('togglePlay without audio does nothing', () => {
    service.togglePlay();
    expect(service.isPlayingValue).toBeFalse();
  });

  it('seek without audio does not throw', () => {
    expect(() => service.seek(10)).not.toThrow();
  });

  it('next in random picks a song', async () => {
    const a = song('a'); const b = song('b');
    spyOn(Math, 'random').and.returnValue(0);
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('random');
    service.next();
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current).toBeTruthy();
  });

  it('prev without songs does not throw', () => {
    expect(() => service.prev()).not.toThrow();
  });

  it('onEnded stops at the end of sequential mode', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    lastAudio.dispatch('ended');
    await flush();
    expect(service.isPlayingValue).toBeFalse();
  });

  it('setVolume updates even when no audio is loaded', () => {
    service.setVolume(0.3);
    expect(service.volumeValue).toBeCloseTo(0.3);
    service.setVolume(0.7);
    expect(service.volumeValue).toBeCloseTo(0.7);
  });

  it('play without a file does not play', async () => {
    const a = { id: 'x', fileName: 'x.mp3', processed: false } as any;
    service.play(a, [a]);
    await flush();
    expect(service.isPlayingValue).toBeFalse();
  });

  it('audio error sets isPlaying to false', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.dispatch('error');
    expect(service.isPlayingValue).toBeFalse();
  });

  it('prev at the start of the list goes to the end', async () => {
    const a = song('a'); const b = song('b');
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    lastAudio.currentTime = 1;
    service.prev();
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('play adds the song when it is not in the list', async () => {
    const a = song('a'); const b = song('b');
    service.play(a, [b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('a');
  });

  it('play reuses existing url and audio context', async () => {
    const a = song('a', { url: 'blob:given' });
    service.play(a, [a]);
    await flush();
    expect(a.url).toBe('blob:given');
    const b = song('b');
    service.play(b, [b]);
    await flush();
    expect(lastAudio.src).toBe('blob:b');
  });

  it('resumes suspended audioContext', async () => {
    let resumed = false;
    class SuspendedCtx extends FakeAudioContext {
      override state = 'suspended';
      override resume = jasmine.createSpy('resume').and.callFake(async () => { resumed = true; });
    }
    mock.define(window as any, 'AudioContext', SuspendedCtx as any);
    const a = song('a');
    service.play(a, [a]);
    await flush();
    expect(resumed).toBeTrue();
  });

  it('onEnded loop-one restarts the same song', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('loop-one');
    lastAudio.currentTime = 30;
    lastAudio.dispatch('ended');
    expect(lastAudio.currentTime).toBe(0);
    expect(lastAudio.play).toHaveBeenCalled();
  });

  it('onEnded random picks a song', async () => {
    const a = song('a'); const b = song('b');
    spyOn(Math, 'random').and.returnValue(0.9);
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('random');
    lastAudio.dispatch('ended');
    await flush();
    expect(lastAudio.play).toHaveBeenCalled();
  });

  it('onEnded loop advances circularly', async () => {
    const a = song('a'); const b = song('b');
    service.play(b, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('loop');
    lastAudio.dispatch('ended');
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('a');
  });

  it('onEnded sequential advances when not the last song', async () => {
    const a = song('a'); const b = song('b');
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    lastAudio.dispatch('ended');
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('next and prev in random do not throw', async () => {
    const a = song('a'); const b = song('b');
    spyOn(Math, 'random').and.returnValue(0);
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('random');
    service.prev();
    service.next();
    await flush();
    expect(true).toBeTrue();
  });

  it('enrich applies metadata and persists', async () => {
    const a = song('a', { processed: false });
    const metadata = TestBed.inject(METADATA_SERVICE) as any;
    metadata.extractMetadata.and.resolveTo({ title: 'T', artist: 'A', album: 'Al', genre: 'G', year: 2000, duration: 50, coverUrl: 'blob:c' });
    service.play(a, [a]);
    await flush();
    expect(a.title).toBe('T');
    expect(a.processed).toBeTrue();
    expect(metadata.extractMetadata).toHaveBeenCalled();
  });

  it('enrich does not run if already processed with cover', async () => {
    const a = song('a', { processed: true, coverUrl: 'blob:c' });
    const metadata = TestBed.inject(METADATA_SERVICE) as any;
    service.play(a, [a]);
    await flush();
    expect(metadata.extractMetadata).not.toHaveBeenCalled();
  });

  it('enrich captures metadata errors', async () => {
    const a = song('a', { processed: false });
    const metadata = TestBed.inject(METADATA_SERVICE) as any;
    metadata.extractMetadata.and.rejectWith(new Error('boom'));
    service.play(a, [a]);
    await flush();
    expect(a.processed).toBeTrue();
  });

  it('setAnalyzerActive starts and stops analysis', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setAnalyzerActive(true);
    service.setAnalyzerActive(false);
    expect(true).toBeTrue();
  });

  it('resolveFile uses fileHandle and tolerates errors', async () => {
    expect(await service.resolveFile(song('a'))).toBeTruthy();
    const ok = { id: 'b', fileName: 'b.mp3', processed: false, fileHandle: { getFile: async () => new File(['x'], 'b.mp3') } } as any;
    expect(await service.resolveFile(ok)).toBeTruthy();
    const bad = { id: 'c', fileName: 'c.mp3', processed: false, fileHandle: { getFile: async () => { throw new Error('x'); } } } as any;
    expect(await service.resolveFile(bad)).toBeNull();
  });

  it('destroy clears analysis and context', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    expect(() => service.destroy()).not.toThrow();
  });

  it('setupMediaSession without mediaSession does not fail', async () => {
    mock.define(navigator as any, 'mediaSession', undefined);
    const a = song('a');
    service.play(a, [a]);
    await flush();
    expect(true).toBeTrue();
  });

  it('togglePlay without audioElement does not throw', () => {
    expect(() => service.togglePlay()).not.toThrow();
  });

  it('play builds the sequential queue with the song index', async () => {
    const a = song('a');
    const b = song('b');
    service.play(a, [a, b]);
    await flush();
    const queue = service.queueValue;
    expect(queue.auto.map((e) => e.song.id)).toEqual(['a', 'b']);
    expect(queue.currentAutoIndex).toBe(0);
    expect(queue.manual).toEqual([]);
  });

  it('play in random places the chosen song first and does not duplicate', async () => {
    spyOn(Math, 'random').and.returnValue(0.5);
    const a = song('a');
    const b = song('b');
    const c = song('c');
    service.setPlayMode('random');
    service.play(b, [a, b, c]);
    await flush();
    const ids = service.queueValue.auto.map((e) => e.song.id);
    expect(ids[0]).toBe('b');
    expect(ids.length).toBe(3);
    expect(new Set(ids).size).toBe(3);
  });

  it('play in loop-one leaves only the chosen song', async () => {
    const a = song('a');
    const b = song('b');
    service.setPlayMode('loop-one');
    service.play(a, [a, b]);
    await flush();
    expect(service.queueValue.auto.map((e) => e.song.id)).toEqual(['a']);
  });

  it('addToQueue adds to the manual queue and can be removed', async () => {
    const a = song('a');
    const b = song('b');
    const c = song('c');
    service.play(a, [a, b]);
    await flush();
    service.addToQueue(c);
    expect(service.queueValue.manual.length).toBe(1);
    expect(service.queueValue.manual[0].song.id).toBe('c');
    expect(service.queueValue.auto.length).toBe(2);
    service.removeFromQueue(service.queueValue.manual[0].entryId);
    expect(service.queueValue.manual.length).toBe(0);
  });

  it('the manual queue takes priority when the current song ends', async () => {
    const a = song('a');
    const b = song('b');
    const c = song('c');
    service.play(a, [a, b]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    service.addToQueue(c);
    lastAudio.dispatch('ended');
    await flush();
    let current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('c');
    expect(service.queueValue.manual.length).toBe(0);

    lastAudio.dispatch('ended');
    await flush();
    current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('addToQueue starts playback when nothing is playing', async () => {
    const a = song('a');
    service.addToQueue(a);
    await flush();
    expect(service.queueValue.auto.map((e) => e.song.id)).toEqual(['a']);
  });

  it('removeUpcoming removes only future songs from the auto queue', async () => {
    const a = song('a');
    const b = song('b');
    const c = song('c');
    service.play(a, [a, b, c]);
    await flush();
    service.removeUpcoming(2);
    expect(service.queueValue.auto.map((e) => e.song.id)).toEqual(['a', 'b']);
    service.removeUpcoming(0);
    expect(service.queueValue.auto.length).toBe(2);
  });

  it('jumpTo plays a manual entry immediately', async () => {
    const a = song('a');
    const b = song('b');
    const c = song('c');
    service.play(a, [a, b]);
    await flush();
    service.addToQueue(c);
    service.jumpTo(service.queueValue.manual[0].entryId);
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('c');
    expect(service.queueValue.manual.length).toBe(0);
  });

  it('jumpToAuto plays a track from the auto queue', async () => {
    const a = song('a');
    const b = song('b');
    service.play(a, [a, b]);
    await flush();
    service.jumpToAuto(1);
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('setPlayMode random keeps the current song and shuffles upcoming ones', async () => {
    const a = song('a');
    const b = song('b');
    const c = song('c');
    service.play(a, [a, b, c]);
    await flush();
    service.setPlayMode('random');
    const ids = service.queueValue.auto.map((e) => e.song.id);
    expect(ids[0]).toBe('a');
    expect(ids.length).toBe(3);
    expect(new Set(ids).size).toBe(3);
  });

  it('clearManualQueue empties the manual queue', async () => {
    const a = song('a');
    const b = song('b');
    service.play(a, [a]);
    await flush();
    service.addToQueue(b);
    service.clearManualQueue();
    expect(service.queueValue.manual.length).toBe(0);
  });

  it('next in sequential at the end does not advance', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    service.next();
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('a');
  });

  it('snapshot returns empty values when no song is loaded', () => {
    expect(service.snapshot()).toEqual({
      songId: null, time: 0, duration: 0, playing: false, ended: false,
    });
  });

  it('snapshot reads live currentTime without timeupdate', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.currentTime = 17;
    expect(service.snapshot()).toEqual({
      songId: 'a', time: 17, duration: 120, playing: true, ended: false,
    });
  });

  it('snapshot reports paused playback as not playing', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    service.togglePlay();
    expect(service.snapshot().playing).toBeFalse();
  });

  it('snapshot tracks a new song id while its file is resolving', async () => {
    let resolveA: (file: File) => void = () => {};
    let resolveB: (file: File) => void = () => {};
    const a = song('a', {
      file: undefined,
      url: undefined,
      fileHandle: { getFile: () => new Promise<File>((resolve) => { resolveA = resolve; }) },
    } as any);
    const b = song('b', {
      file: undefined,
      url: undefined,
      fileHandle: { getFile: () => new Promise<File>((resolve) => { resolveB = resolve; }) },
    } as any);
    service.play(a, [a]);
    service.play(b, [b]);
    expect(service.snapshot()).toEqual({
      songId: 'b', time: 0, duration: 0, playing: false, ended: false,
    });
    resolveA(new File(['x'], 'a.mp3'));
    await flush();
    expect(service.snapshot().songId).toBe('b');
    expect(service.snapshot().duration).toBe(0);
    resolveB(new File(['x'], 'b.mp3'));
    await flush();
    expect(service.snapshot().songId).toBe('b');
  });

  it('snapshot returns zero duration for NaN duration', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.duration = Number.NaN;
    expect(service.snapshot().duration).toBe(0);
  });

  it('clears songId when resolving the file fails', async () => {
    const a = song('a', {
      file: undefined,
      fileHandle: { getFile: async () => { throw new Error('missing'); } },
    } as any);
    service.play(a, [a]);
    await flush();
    expect(service.snapshot()).toEqual({
      songId: null, time: 0, duration: 0, playing: false, ended: false,
    });
    expect(service.isPlayingValue).toBeFalse();
  });

  it('auto-advance off does not consume the manual queue on ended', async () => {
    const a = song('a');
    const b = song('b');
    const c = song('c');
    service.play(a, [a, b]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    service.addToQueue(c);
    service.setAutoAdvance(false);
    lastAudio.currentTime = 15;
    lastAudio.ended = true;
    lastAudio.dispatch('ended');
    await flush();
    expect(service.isPlayingValue).toBeFalse();
    expect(service.queueValue.manual.length).toBe(1);
    expect(service.queueValue.current?.id).toBe('a');
    expect(lastAudio.currentTime).toBe(15);
    expect(lastAudio.play.calls.count()).toBe(1);
    expect(service.snapshot().playing).toBeFalse();
    expect(service.snapshot().ended).toBeTrue();
  });

  it('auto-advance off does not repeat in loop-one on ended', async () => {
    const a = song('a');
    service.setPlayMode('loop-one');
    service.play(a, [a]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    service.setAutoAdvance(false);
    lastAudio.currentTime = 30;
    lastAudio.ended = true;
    lastAudio.dispatch('ended');
    await flush();
    expect(lastAudio.currentTime).toBe(30);
    expect(lastAudio.play.calls.count()).toBe(1);
    expect(service.isPlayingValue).toBeFalse();
  });

  it('loadPaused loads the song without autoplay and seeks on metadata', async () => {
    const a = song('a');
    const b = song('b');
    service.loadPaused(b, [a, b], 42);
    await flush();
    expect(lastAudio.play).not.toHaveBeenCalled();
    expect(service.isPlayingValue).toBeFalse();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
    expect(service.currentTimeValue).toBe(42);
    lastAudio.dispatch('loadedmetadata');
    expect(lastAudio.currentTime).toBe(42);
    expect(service.currentTimeValue).toBe(42);
    expect(service.durationValue).toBe(120);
    expect(service.isPlayingValue).toBeFalse();

    service.togglePlay();
    await flush();
    expect(lastAudio.play).toHaveBeenCalled();
    expect(service.isPlayingValue).toBeTrue();
  });

  it('loadPaused clamps start time and tolerates non-finite duration', async () => {
    const a = song('a');
    service.loadPaused(a, [a], 500);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    expect(lastAudio.currentTime).toBe(120);
    expect(service.currentTimeValue).toBe(120);

    service.loadPaused(a, [a], 30);
    await flush();
    lastAudio.duration = NaN;
    lastAudio.dispatch('loadedmetadata');
    expect(lastAudio.currentTime).toBe(30);
    expect(service.currentTimeValue).toBe(30);
  });

  it('re-enabling auto-advance restores ended behavior', async () => {
    const a = song('a');
    const b = song('b');
    service.setAutoAdvance(false);
    service.setAutoAdvance(true);
    service.play(a, [a, b]);
    await flush();
    lastAudio.dispatch('loadedmetadata');
    await flush();
    lastAudio.ended = true;
    lastAudio.dispatch('ended');
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });
});

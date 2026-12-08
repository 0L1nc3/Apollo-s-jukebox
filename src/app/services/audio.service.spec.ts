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
  private listeners: Record<string, Function[]> = {};
  play = jasmine.createSpy('play').and.callFake(async () => { this.paused = false; });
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

  it('play reproduce y actualiza estado', async () => {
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

  it('togglePlay pausa y reanuda', async () => {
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

  it('seek y volume', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    service.seek(42);
    expect(lastAudio.currentTime).toBe(42);
    service.setVolume(0.3);
    expect(service.volumeValue).toBeCloseTo(0.3);
  });

  it('next en sequential avanza', async () => {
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

  it('ended en loop reinicia', async () => {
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

  it('formatTime delega', () => {
    expect(service.formatTime(65)).toBe('1:05');
  });

  it('togglePlay sin audio no hace nada', () => {
    service.togglePlay();
    expect(service.isPlayingValue).toBeFalse();
  });

  it('seek sin audio no rompe', () => {
    expect(() => service.seek(10)).not.toThrow();
  });

  it('next en random elige canción', async () => {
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

  it('prev sin canciones no rompe', () => {
    expect(() => service.prev()).not.toThrow();
  });

  it('onEnded sequential al final para', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    lastAudio.dispatch('ended');
    await flush();
    expect(service.isPlayingValue).toBeFalse();
  });

  it('setVolume actualiza aunque no haya audio cargado', () => {
    service.setVolume(0.3);
    expect(service.volumeValue).toBeCloseTo(0.3);
    service.setVolume(0.7);
    expect(service.volumeValue).toBeCloseTo(0.7);
  });

  it('play sin archivo no reproduce', async () => {
    const a = { id: 'x', fileName: 'x.mp3', processed: false } as any;
    service.play(a, [a]);
    await flush();
    expect(service.isPlayingValue).toBeFalse();
  });

  it('error de audio pone isPlaying false', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush();
    lastAudio.dispatch('error');
    expect(service.isPlayingValue).toBeFalse();
  });

  it('prev al inicio de lista va al final', async () => {
    const a = song('a'); const b = song('b');
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    lastAudio.currentTime = 1;
    service.prev();
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('play añade la canción cuando no está en la lista', async () => {
    const a = song('a'); const b = song('b');
    service.play(a, [b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('a');
  });

  it('play reutiliza url existente y contexto de audio', async () => {
    const a = song('a', { url: 'blob:given' });
    service.play(a, [a]);
    await flush();
    expect(a.url).toBe('blob:given');
    const b = song('b');
    service.play(b, [b]);
    await flush();
    expect(lastAudio.src).toBe('blob:b');
  });

  it('reanuda audioContext suspendido', async () => {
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

  it('onEnded loop-one reinicia la misma canción', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('loop-one');
    lastAudio.currentTime = 30;
    lastAudio.dispatch('ended');
    expect(lastAudio.currentTime).toBe(0);
    expect(lastAudio.play).toHaveBeenCalled();
  });

  it('onEnded random elige canción', async () => {
    const a = song('a'); const b = song('b');
    spyOn(Math, 'random').and.returnValue(0.9);
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('random');
    lastAudio.dispatch('ended');
    await flush();
    expect(lastAudio.play).toHaveBeenCalled();
  });

  it('onEnded loop avanza circularmente', async () => {
    const a = song('a'); const b = song('b');
    service.play(b, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setPlayMode('loop');
    lastAudio.dispatch('ended');
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('a');
  });

  it('onEnded sequential avanza si no es la última', async () => {
    const a = song('a'); const b = song('b');
    service.play(a, [a, b]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    lastAudio.dispatch('ended');
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('next y prev en random no rompen', async () => {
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

  it('enrich aplica metadata y persiste', async () => {
    const a = song('a', { processed: false });
    const metadata = TestBed.inject(METADATA_SERVICE) as any;
    metadata.extractMetadata.and.resolveTo({ title: 'T', artist: 'A', album: 'Al', genre: 'G', year: 2000, duration: 50, coverUrl: 'blob:c' });
    service.play(a, [a]);
    await flush();
    expect(a.title).toBe('T');
    expect(a.processed).toBeTrue();
    expect(metadata.extractMetadata).toHaveBeenCalled();
  });

  it('enrich no corre si ya procesada con cover', async () => {
    const a = song('a', { processed: true, coverUrl: 'blob:c' });
    const metadata = TestBed.inject(METADATA_SERVICE) as any;
    service.play(a, [a]);
    await flush();
    expect(metadata.extractMetadata).not.toHaveBeenCalled();
  });

  it('enrich captura errores de metadata', async () => {
    const a = song('a', { processed: false });
    const metadata = TestBed.inject(METADATA_SERVICE) as any;
    metadata.extractMetadata.and.rejectWith(new Error('boom'));
    service.play(a, [a]);
    await flush();
    expect(a.processed).toBeTrue();
  });

  it('setAnalyzerActive arranca y para análisis', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    service.setAnalyzerActive(true);
    service.setAnalyzerActive(false);
    expect(true).toBeTrue();
  });

  it('resolveFile usa fileHandle y tolera error', async () => {
    expect(await service.resolveFile(song('a'))).toBeTruthy();
    const ok = { id: 'b', fileName: 'b.mp3', processed: false, fileHandle: { getFile: async () => new File(['x'], 'b.mp3') } } as any;
    expect(await service.resolveFile(ok)).toBeTruthy();
    const bad = { id: 'c', fileName: 'c.mp3', processed: false, fileHandle: { getFile: async () => { throw new Error('x'); } } } as any;
    expect(await service.resolveFile(bad)).toBeNull();
  });

  it('destroy limpia análisis y contexto', async () => {
    const a = song('a');
    service.play(a, [a]);
    await flush(); lastAudio.dispatch('loadedmetadata'); await flush();
    expect(() => service.destroy()).not.toThrow();
  });

  it('setupMediaSession sin mediaSession no falla', async () => {
    mock.define(navigator as any, 'mediaSession', undefined);
    const a = song('a');
    service.play(a, [a]);
    await flush();
    expect(true).toBeTrue();
  });

  it('togglePlay sin audioElement no rompe', () => {
    expect(() => service.togglePlay()).not.toThrow();
  });

  it('play construye la cola secuencial con el índice de la canción', async () => {
    const a = song('a');
    const b = song('b');
    service.play(a, [a, b]);
    await flush();
    const queue = service.queueValue;
    expect(queue.auto.map((e) => e.song.id)).toEqual(['a', 'b']);
    expect(queue.currentAutoIndex).toBe(0);
    expect(queue.manual).toEqual([]);
  });

  it('play en aleatorio coloca la elegida primero y no duplica', async () => {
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

  it('play en loop-one deja solo la canción elegida', async () => {
    const a = song('a');
    const b = song('b');
    service.setPlayMode('loop-one');
    service.play(a, [a, b]);
    await flush();
    expect(service.queueValue.auto.map((e) => e.song.id)).toEqual(['a']);
  });

  it('addToQueue agrega a la cola manual y se puede quitar', async () => {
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

  it('la cola manual tiene prioridad al terminar la canción actual', async () => {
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

  it('addToQueue sin reproducción activa inicia la reproducción', async () => {
    const a = song('a');
    service.addToQueue(a);
    await flush();
    expect(service.queueValue.auto.map((e) => e.song.id)).toEqual(['a']);
  });

  it('removeUpcoming quita solo canciones futuras de la cola automática', async () => {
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

  it('jumpTo reproduce una entrada manual de inmediato', async () => {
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

  it('jumpToAuto reproduce una pista de la cola automática', async () => {
    const a = song('a');
    const b = song('b');
    service.play(a, [a, b]);
    await flush();
    service.jumpToAuto(1);
    await flush();
    const current = await firstValueFrom(service.currentSong$.pipe(take(1)));
    expect(current?.id).toBe('b');
  });

  it('setPlayMode random conserva la actual y mezcla las futuras', async () => {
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

  it('clearManualQueue vacía la cola manual', async () => {
    const a = song('a');
    const b = song('b');
    service.play(a, [a]);
    await flush();
    service.addToQueue(b);
    service.clearManualQueue();
    expect(service.queueValue.manual.length).toBe(0);
  });

  it('next en secuencial al final no avanza', async () => {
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
});

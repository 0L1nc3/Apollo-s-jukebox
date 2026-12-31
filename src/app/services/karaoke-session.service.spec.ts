import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { KaraokeSessionService } from './karaoke-session.service';
import { Song } from '../models/song.model';
import { AUDIO_PLAYER, MIC_INPUT, PLAYBACK_CLOCK } from '../interfaces/tokens';
import { IAudioPlayer } from '../interfaces/audio-player.interface';
import { IPlaybackClock, PlaybackSnapshot } from '../interfaces/playback-clock.interface';
import { IMicInput, MicError } from '../interfaces/mic-input.interface';

function songWith(
  id: string,
  lyrics: Array<[number, string]> | undefined,
  extra: Partial<Song> = {},
): Song {
  return {
    id,
    fileName: `${id}.mp3`,
    processed: true,
    lrcTimings: lyrics?.map(([time, text]) => ({ time, text })),
    ...extra,
  };
}

function deferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('KaraokeSessionService', () => {
  let service: KaraokeSessionService;
  let currentSong$: BehaviorSubject<Song | null>;
  let env: {
    songId: string | null;
    time: number;
    duration: number;
    playing: boolean;
    ended: boolean;
    level: number;
    autoAdvance: boolean;
    micStart: jasmine.Spy;
    micStop: jasmine.Spy;
    togglePlay: jasmine.Spy;
    seek: jasmine.Spy;
    setAutoAdvance: jasmine.Spy;
  };

  function configure(initial: Song | null = songWith('s1', [[0, 'A'], [2, 'B']], { duration: 10 })): void {
    currentSong$ = new BehaviorSubject<Song | null>(initial);
    env = {
      songId: initial?.id ?? null,
      time: 0,
      duration: 10,
      playing: false,
      ended: false,
      level: 0,
      autoAdvance: true,
      micStart: jasmine.createSpy('mic.start').and.callFake(async (): Promise<MicError | null> => null),
      micStop: jasmine.createSpy('mic.stop'),
      togglePlay: jasmine.createSpy('player.togglePlay').and.callFake(() => {
        env.playing = !env.playing;
      }),
      seek: jasmine.createSpy('player.seek').and.callFake((time: number) => {
        env.time = time;
        env.ended = false;
      }),
      setAutoAdvance: jasmine.createSpy('clock.setAutoAdvance').and.callFake((enabled: boolean) => {
        env.autoAdvance = enabled;
      }),
    };

    const player: IAudioPlayer = {
      currentSong$: currentSong$.asObservable(),
      isPlaying$: new BehaviorSubject(false).asObservable(),
      currentTime$: new BehaviorSubject(0).asObservable(),
      duration$: new BehaviorSubject(0).asObservable(),
      volume$: new BehaviorSubject(0.8).asObservable(),
      currentTimeValue: 0,
      durationValue: 0,
      isPlayingValue: false,
      volumeValue: 0.8,
      play: jasmine.createSpy('player.play'),
      loadPaused: jasmine.createSpy('player.loadPaused'),
      togglePlay: env.togglePlay,
      seek: env.seek,
      setVolume: jasmine.createSpy('player.setVolume'),
      formatTime: (seconds: number) => String(seconds),
      resolveFile: async () => null,
    };
    const clock: IPlaybackClock = {
      snapshot(): PlaybackSnapshot {
        return {
          songId: env.songId,
          time: env.time,
          duration: env.duration,
          playing: env.playing,
          ended: env.ended,
        };
      },
      setAutoAdvance: env.setAutoAdvance,
    };
    const mic: IMicInput = {
      start: env.micStart,
      level: () => env.level,
      stop: env.micStop,
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AUDIO_PLAYER, useValue: player },
        { provide: PLAYBACK_CLOCK, useValue: clock },
        { provide: MIC_INPUT, useValue: mic },
      ],
    });
    service = TestBed.inject(KaraokeSessionService);
  }

  function emitSong(song: Song | null): void {
    currentSong$.next(song);
    if (song) env.songId = song.id;
  }

  function begin(initialPlaying = true): void {
    env.playing = initialPlaying;
    void service.start();
    flushMicrotasks();
  }

  function calibrate(initialPlaying = true): void {
    begin(initialPlaying);
    env.level = 0;
    tick(1000);
  }

  function advance(seconds: number, step = 0.05): void {
    const steps = Math.round(seconds / step);
    for (let i = 0; i < steps; i++) {
      env.time = Math.round((env.time + step) * 1e6) / 1e6;
      tick(step * 1000);
    }
  }

  beforeEach(() => {
    configure();
  });

  it('reports permission denied without touching playback', fakeAsync(() => {
    env.micStart.and.returnValue(Promise.resolve('denied'));

    begin(true);

    expect(service.state()).toBe('idle');
    expect(service.error()).toBe('denied');
    expect(service.result()).toBeNull();
    expect(service.progress()).toEqual({ sung: 0, total: 0 });
    expect(env.togglePlay).not.toHaveBeenCalled();
    expect(env.seek).not.toHaveBeenCalled();
    expect(env.micStop).toHaveBeenCalled();
    expect(env.autoAdvance).toBeTrue();
    tick(1000);
    expect(service.state()).toBe('idle');
  }));

  it('does not open the microphone when there are no synced lyrics', fakeAsync(() => {
    emitSong(songWith('plain', undefined));
    expect(service.canStart()).toBeFalse();

    void service.start();
    flushMicrotasks();

    expect(env.micStart).not.toHaveBeenCalled();
    expect(service.state()).toBe('idle');

    emitSong(songWith('empty', [[0, '♪'], [1, '   ']]));
    expect(service.canStart()).toBeFalse();
    void service.start();
    flushMicrotasks();
    expect(env.micStart).not.toHaveBeenCalled();
  }));

  it('requires the playback clock song id to match the current song', fakeAsync(() => {
    env.songId = 'other';
    expect(service.canStart()).toBeFalse();
    void service.start();
    flushMicrotasks();
    expect(env.micStart).not.toHaveBeenCalled();

    env.songId = 's1';
    expect(service.canStart()).toBeTrue();

    emitSong(null);
    expect(service.canStart()).toBeFalse();
  }));

  it('falls back to the song duration when the clock duration is invalid', () => {
    env.duration = 0;
    currentSong$.next(songWith('s1', [[5, 'Late']], { duration: 10 }));
    expect(service.canStart()).toBeTrue();

    currentSong$.next(songWith('s1', [[5, 'Late']], { duration: Number.NaN }));
    expect(service.canStart()).toBeTrue();

    currentSong$.next(songWith('s1', [[0, 'Start']], { duration: undefined }));
    expect(service.canStart()).toBeTrue();
  });

  it('scores 100 with continuous voice through the windows', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A'], [2, 'B']], {
      duration: 4,
      title: 'My Song',
      artist: 'The Artist',
    }));
    env.duration = 4;
    calibrate(true);
    expect(service.state()).toBe('singing');
    expect(env.playing).toBeTrue();

    env.level = 0.5;
    advance(4);

    expect(service.progress()).toEqual({ sung: 2, total: 2 });
    service.finish();

    expect(service.state()).toBe('finished');
    const result = service.result()!;
    expect(result.score).toBe(100);
    expect(result.sungLines).toBe(2);
    expect(result.totalLines).toBe(2);
    expect(result.title).toBe('My Song');
    expect(result.artist).toBe('The Artist');
    expect(service.progress()).toEqual({ sung: 2, total: 2 });
    expect(service.level()).toBe(0);
    expect(service.voice()).toBeFalse();
    expect(env.micStop).toHaveBeenCalled();
    expect(env.autoAdvance).toBeTrue();
  }));

  it('scores 0 with silence and uses the file name when title is missing', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A'], [2, 'B']], { duration: 10 }));
    calibrate(false);
    expect(env.togglePlay).toHaveBeenCalledTimes(1);

    env.level = 0;
    advance(4);
    service.finish();

    const result = service.result()!;
    expect(result.score).toBe(0);
    expect(result.sungLines).toBe(0);
    expect(result.title).toBe('s1.mp3');
    expect(result.artist).toBe('');
  }));

  it('updates live progress only for closed lines that meet 35%', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A'], [2, 'B']], { duration: 4 }));
    env.duration = 4;
    calibrate();
    env.level = 0.5;

    advance(1.5);
    expect(service.progress()).toEqual({ sung: 0, total: 2 });

    advance(0.5);
    expect(service.progress()).toEqual({ sung: 1, total: 2 });

    env.level = 0;
    advance(2);
    expect(service.progress()).toEqual({ sung: 1, total: 2 });

    service.finish();
    expect(service.result()!.score).toBe(50);
    expect(service.progress()).toEqual({ sung: 1, total: 2 });
  }));

  it('counts an open line that already reached 35% when finishing early', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A']], { duration: 10 }));
    calibrate();
    env.level = 0.5;
    advance(3);

    expect(service.progress()).toEqual({ sung: 0, total: 1 });
    service.finish();
    expect(service.result()!.score).toBe(100);
    expect(service.progress()).toEqual({ sung: 1, total: 1 });
  }));

  it('does not count paused time and resumes from the current playback time', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A']], { duration: 10 }));
    calibrate();
    env.level = 0.5;
    advance(2);

    env.playing = false;
    env.time = 2.05;
    tick(50);
    expect(service.state()).toBe('paused');

    env.time = 5;
    tick(50);
    expect(service.state()).toBe('paused');

    env.playing = true;
    env.time = 5.05;
    tick(50);
    expect(service.state()).toBe('singing');

    advance(0.7);
    service.finish();
    expect(service.result()!.score).toBe(0);
  }));

  it('ignores forward and backward seek jumps', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A']], { duration: 10 }));
    calibrate();
    env.level = 0.5;

    advance(2);
    env.time = 5;
    tick(50);
    advance(0.7);
    service.finish();
    expect(service.result()!.score).toBe(0);

    // A fresh session: a backward jump re-syncs instead of counting extra time.
    service.dismiss();
    env.playing = false;
    env.time = 0;
    env.level = 0;
    calibrate();
    env.level = 0.5;
    advance(2);
    env.time = 1;
    tick(50);
    advance(1);
    service.finish();
    expect(service.result()!.score).toBe(0);
  }));

  it('ignores non-finite playback time without throwing', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A']], { duration: 10 }));
    calibrate();
    env.level = 0.5;
    env.time = Number.NaN;
    tick(50);
    service.finish();
    expect(service.state()).toBe('finished');
  }));

  it('finishes with the original song when the song changes while singing', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A']], { duration: 2, title: 'Original', artist: 'Singer' }));
    env.duration = 2;
    calibrate();
    env.level = 0.5;
    advance(1);
    const togglesBefore = env.togglePlay.calls.count();

    const nextSong = songWith('s2', [[0, 'B']], { duration: 10, title: 'Next' });
    emitSong(nextSong);
    env.playing = true;

    expect(service.state()).toBe('finished');
    const result = service.result()!;
    expect(result.title).toBe('Original');
    expect(result.artist).toBe('Singer');
    expect(result.sungLines).toBe(1);
    expect(env.togglePlay).toHaveBeenCalledTimes(togglesBefore);
    expect(env.micStop).toHaveBeenCalled();
    expect(env.autoAdvance).toBeTrue();
    tick(500);
    expect(service.state()).toBe('finished');
    expect(env.togglePlay).toHaveBeenCalledTimes(togglesBefore);
  }));

  it('ends the session when the playback clock changes song', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A']], { duration: 10 }));
    calibrate();
    env.songId = 's2';
    tick(50);
    expect(service.state()).toBe('finished');
    expect(service.result()).not.toBeNull();
    expect(env.autoAdvance).toBeTrue();
  }));

  it('aborts calibration without a result when the song changes', fakeAsync(() => {
    const pending = deferred<MicError | null>();
    env.micStart.and.returnValue(pending.promise);

    begin(true);
    expect(service.state()).toBe('calibrating');
    emitSong(songWith('s2', [[0, 'B']], { duration: 10 }));

    expect(service.state()).toBe('idle');
    expect(service.result()).toBeNull();
    expect(env.togglePlay).not.toHaveBeenCalled();
    expect(env.seek).not.toHaveBeenCalled();

    pending.resolve(null);
    flushMicrotasks();
    expect(env.micStop).toHaveBeenCalled();
    tick(1000);
    expect(service.state()).toBe('idle');
    expect(env.togglePlay).not.toHaveBeenCalled();
  }));

  it('aborts calibration when the clock reports another song before completion', fakeAsync(() => {
    begin(true);
    env.songId = 's2';
    tick(50);

    expect(service.state()).toBe('idle');
    expect(service.result()).toBeNull();
    expect(env.micStop).toHaveBeenCalled();
    expect(env.autoAdvance).toBeTrue();
  }));

  it('does not start playback when permission arrives after cancel', fakeAsync(() => {
    const pending = deferred<MicError | null>();
    env.micStart.and.returnValue(pending.promise);

    begin(true);
    service.cancel();
    expect(service.state()).toBe('idle');
    expect(env.togglePlay).not.toHaveBeenCalled();
    expect(service.result()).toBeNull();

    pending.resolve(null);
    flushMicrotasks();
    expect(env.micStop).toHaveBeenCalled();
    expect(env.togglePlay).not.toHaveBeenCalled();
    tick(1000);
    expect(env.togglePlay).not.toHaveBeenCalled();
    expect(env.autoAdvance).toBeTrue();
  }));

  it('produces a single result on ended and cleans up once', fakeAsync(() => {
    emitSong(songWith('s1', [[0, 'A']], { duration: 10, title: 'Closing', artist: 'Voice' }));
    calibrate();
    env.level = 0.5;
    advance(1);

    env.ended = true;
    env.playing = false;
    tick(50);
    const first = service.result();
    expect(service.state()).toBe('finished');
    expect(first).not.toBeNull();
    tick(200);
    expect(service.result()).toBe(first);
    expect(env.micStop).toHaveBeenCalledTimes(1);
    expect(env.autoAdvance).toBeTrue();

    service.finish();
    expect(service.result()).toBe(first);
  }));

  it('cancel during singing leaves music paused and discards the result', fakeAsync(() => {
    calibrate();
    env.level = 0.5;
    advance(1);
    expect(env.playing).toBeTrue();

    service.cancel();

    expect(service.state()).toBe('idle');
    expect(service.result()).toBeNull();
    expect(service.progress()).toEqual({ sung: 0, total: 0 });
    expect(env.playing).toBeFalse();
    expect(env.micStop).toHaveBeenCalled();
    expect(env.autoAdvance).toBeTrue();
    expect(service.level()).toBe(0);
    expect(service.voice()).toBeFalse();
  }));

  it('cancel during calibrating leaves music paused without a result', fakeAsync(() => {
    begin(true);
    tick(200);
    expect(service.state()).toBe('calibrating');
    expect(env.playing).toBeFalse();
    const seekCalls = env.seek.calls.count();

    service.cancel();

    expect(service.state()).toBe('idle');
    expect(service.result()).toBeNull();
    expect(env.playing).toBeFalse();
    expect(env.seek).toHaveBeenCalledTimes(seekCalls);
    expect(env.autoAdvance).toBeTrue();
  }));

  it('keeps playing after finish and dismiss returns to idle', fakeAsync(() => {
    calibrate();
    env.level = 0.5;
    advance(1);
    service.finish();

    expect(env.playing).toBeTrue();
    const result = service.result();
    service.dismiss();
    expect(service.state()).toBe('idle');
    expect(service.result()).toBeNull();

    service.finish();
    service.cancel();
    service.dismiss();
    expect(service.result()).toBeNull();
    expect(env.micStop).toHaveBeenCalledTimes(1);
    expect(result).not.toBeNull();
  }));

  it('ignores repeated start while a session is active', fakeAsync(() => {
    const pending = deferred<MicError | null>();
    env.micStart.and.returnValue(pending.promise);

    begin(true);
    void service.start();
    flushMicrotasks();

    expect(env.micStart).toHaveBeenCalledTimes(1);
    service.cancel();
    pending.resolve(null);
    flushMicrotasks();
  }));

  it('releases resources on destroy', fakeAsync(() => {
    calibrate();
    env.level = 0.5;
    advance(1);

    service.ngOnDestroy();

    expect(service.state()).toBe('idle');
    expect(env.micStop).toHaveBeenCalled();
    expect(env.autoAdvance).toBeTrue();
    expect(service.level()).toBe(0);
    tick(500);
    expect(service.state()).toBe('idle');
  }));

  it('handles song change to null while singing as the end of the session', fakeAsync(() => {
    calibrate();
    env.level = 0.5;
    advance(1);
    emitSong(null);
    expect(service.state()).toBe('finished');
    expect(service.result()).not.toBeNull();
  }));

  it('still starts when playback was paused before starting', fakeAsync(() => {
    calibrate(false);
    expect(env.togglePlay).toHaveBeenCalledTimes(1);
    expect(service.state()).toBe('singing');
    expect(env.playing).toBeTrue();
  }));

  it('does not play again if playback resumed during calibration', fakeAsync(() => {
    begin(true);
    env.level = 0;
    tick(950);
    expect(service.state()).toBe('calibrating');
    env.playing = true;
    tick(50);
    expect(service.state()).toBe('singing');
    expect(env.playing).toBeTrue();
  }));
});

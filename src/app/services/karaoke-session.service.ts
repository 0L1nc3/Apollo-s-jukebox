import { Injectable, OnDestroy, Signal, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { Song } from '../models/song.model';
import { IAudioPlayer } from '../interfaces/audio-player.interface';
import { IPlaybackClock, PlaybackSnapshot } from '../interfaces/playback-clock.interface';
import { IMicInput, MicError } from '../interfaces/mic-input.interface';
import {
  IKaraokeSession,
  KaraokeProgress,
  KaraokeResult,
  KaraokeState,
} from '../interfaces/karaoke-session.interface';
import { AUDIO_PLAYER, MIC_INPUT, PLAYBACK_CLOCK } from '../interfaces/tokens';
import { buildLineWindows, LineWindow } from '../utils/karaoke-windows';
import { scoreSession, VoiceSample } from '../utils/karaoke-scoring';
import { isVoice, voiceThreshold } from '../utils/voice-detector';

const TICK_MS = 50;
const CALIBRATION_TICKS = 20;
const MAX_SAMPLE_SECONDS = 0.5;

@Injectable({ providedIn: 'root' })
export class KaraokeSessionService implements IKaraokeSession, OnDestroy {
  private readonly player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private readonly clock = inject<IPlaybackClock>(PLAYBACK_CLOCK);
  private readonly mic = inject<IMicInput>(MIC_INPUT);

  private readonly stateSignal = signal<KaraokeState>('idle');
  private readonly errorSignal = signal<MicError | null>(null);
  private readonly levelSignal = signal(0);
  private readonly voiceSignal = signal(false);
  private readonly progressSignal = signal<KaraokeProgress>({ sung: 0, total: 0 });
  private readonly resultSignal = signal<KaraokeResult | null>(null);

  readonly state: Signal<KaraokeState> = this.stateSignal.asReadonly();
  readonly error: Signal<MicError | null> = this.errorSignal.asReadonly();
  readonly level: Signal<number> = this.levelSignal.asReadonly();
  readonly voice: Signal<boolean> = this.voiceSignal.asReadonly();
  readonly progress: Signal<KaraokeProgress> = this.progressSignal.asReadonly();
  readonly result: Signal<KaraokeResult | null> = this.resultSignal.asReadonly();

  private currentSong: Song | null = null;
  private readonly currentSongSub: Subscription;

  private sessionSong: Song | null = null;
  private sessionTitle = '';
  private sessionArtist = '';
  private windows: LineWindow[] = [];
  private samples: VoiceSample[] = [];
  private previousTime = 0;
  private threshold = voiceThreshold([]);
  private calibration: number[] = [];
  private calibrationTicks = 0;
  private evaluated = new Set<number>();
  private sungClosed = new Set<number>();
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private generation = 0;
  private playerTouched = false;

  constructor() {
    this.currentSongSub = this.player.currentSong$.subscribe((song) => {
      this.currentSong = song;
      this.onCurrentSongChange(song);
    });
  }

  canStart(): boolean {
    return this.startCandidate() !== null;
  }

  async start(): Promise<void> {
    if (this.stateSignal() !== 'idle') return;
    const candidate = this.startCandidate();
    if (!candidate) return;
    const { song, windows } = candidate;

    const generation = ++this.generation;
    this.errorSignal.set(null);
    this.resultSignal.set(null);
    this.sessionSong = song;
    this.sessionTitle = song.title || song.fileName;
    this.sessionArtist = song.artist || '';
    this.windows = windows;
    this.samples = [];
    this.evaluated = new Set<number>();
    this.sungClosed = new Set<number>();
    this.calibration = [];
    this.calibrationTicks = 0;
    this.threshold = voiceThreshold([]);
    this.levelSignal.set(0);
    this.voiceSignal.set(false);
    this.progressSignal.set({ sung: 0, total: windows.length });
    this.playerTouched = false;
    this.stateSignal.set('calibrating');

    const error = await this.mic.start();
    if (generation !== this.generation) {
      this.mic.stop();
      return;
    }
    if (error) {
      this.failMicrophone(error);
      return;
    }

    this.playerTouched = true;
    this.clock.setAutoAdvance(false);
    if (this.clock.snapshot().playing) {
      this.player.togglePlay();
    }
    this.startInterval();
  }

  finish(): void {
    this.finalize();
  }

  cancel(): void {
    const state = this.stateSignal();
    if (state !== 'calibrating' && state !== 'singing' && state !== 'paused') return;

    this.generation++;
    if (this.playerTouched && this.clock.snapshot().playing) {
      this.player.togglePlay();
    }
    this.cleanup();
    this.progressSignal.set({ sung: 0, total: 0 });
    this.resultSignal.set(null);
    this.errorSignal.set(null);
    this.stateSignal.set('idle');
    this.clearSession();
  }

  dismiss(): void {
    if (this.stateSignal() !== 'finished') return;
    this.resultSignal.set(null);
    this.stateSignal.set('idle');
  }

  ngOnDestroy(): void {
    this.currentSongSub.unsubscribe();
    this.generation++;
    this.cleanup();
    this.stateSignal.set('idle');
    this.clearSession();
  }

  private startCandidate(): {
    song: Song;
    windows: LineWindow[];
  } | null {
    const song = this.currentSong;
    if (!song) return null;
    const snapshot = this.clock.snapshot();
    if (snapshot.songId !== song.id) return null;
    const windows = this.windowsFor(song, snapshot);
    if (windows.length === 0) return null;
    return { song, windows };
  }

  private windowsFor(song: Song, snapshot: PlaybackSnapshot): LineWindow[] {
    let duration = 0;
    if (Number.isFinite(snapshot.duration) && snapshot.duration > 0) {
      duration = snapshot.duration;
    } else if (
      song.duration !== undefined &&
      Number.isFinite(song.duration) &&
      song.duration > 0
    ) {
      duration = song.duration;
    }
    return buildLineWindows(song.lrcTimings ?? [], duration);
  }

  private startInterval(): void {
    this.clearInterval();
    this.intervalId = setInterval(() => this.tick(), TICK_MS);
  }

  private clearInterval(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private tick(): void {
    const state = this.stateSignal();
    if (state !== 'calibrating' && state !== 'singing' && state !== 'paused') return;

    const snapshot = this.clock.snapshot();
    if (this.sessionSong && snapshot.songId !== this.sessionSong.id) {
      if (state === 'calibrating') {
        this.abortCalibration();
      } else {
        this.finalize();
      }
      return;
    }

    const level = this.mic.level();
    this.levelSignal.set(level);

    if (state === 'calibrating') {
      this.calibration.push(level);
      this.calibrationTicks++;
      if (this.calibrationTicks >= CALIBRATION_TICKS) {
        this.threshold = voiceThreshold(this.calibration);
        this.calibration = [];
        this.previousTime = 0;
        this.voiceSignal.set(false);
        this.player.seek(0);
        const afterSeek = this.clock.snapshot();
        if (!afterSeek.playing && !afterSeek.ended) {
          this.player.togglePlay();
        }
        this.stateSignal.set('singing');
      }
      return;
    }

    const voice = isVoice(level, this.threshold, this.voiceSignal());
    this.voiceSignal.set(voice);

    if (snapshot.ended) {
      this.finalize();
      return;
    }

    if (!snapshot.playing) {
      this.previousTime = snapshot.time;
      if (state !== 'paused') this.stateSignal.set('paused');
      return;
    }

    if (state === 'paused') {
      this.previousTime = snapshot.time;
      this.stateSignal.set('singing');
      return;
    }

    const time = snapshot.time;
    const dt = time - this.previousTime;
    if (
      Number.isFinite(time) &&
      Number.isFinite(this.previousTime) &&
      dt > 0 &&
      dt <= MAX_SAMPLE_SECONDS
    ) {
      this.samples.push({ time: this.previousTime, dt, voice });
      this.updateProgress(time);
    }
    this.previousTime = time;
  }

  private updateProgress(time: number): void {
    for (let i = 0; i < this.windows.length; i++) {
      if (this.evaluated.has(i)) continue;
      const window = this.windows[i];
      if (window.end > time) continue;
      this.evaluated.add(i);
      if (scoreSession([window], this.samples).sung[0]) {
        this.sungClosed.add(i);
      }
    }
    const sung = this.sungClosed.size;
    if (sung !== this.progressSignal().sung) {
      this.progressSignal.set({ sung, total: this.windows.length });
    }
  }

  private finalize(): void {
    const state = this.stateSignal();
    if (state !== 'singing' && state !== 'paused') return;

    this.generation++;
    const scored = scoreSession(this.windows, this.samples);
    const result: KaraokeResult = {
      ...scored,
      title: this.sessionTitle,
      artist: this.sessionArtist,
    };
    this.cleanup();
    this.progressSignal.set({ sung: scored.sungLines, total: scored.totalLines });
    this.resultSignal.set(result);
    this.stateSignal.set('finished');
    this.clearSession();
  }

  private failMicrophone(error: MicError): void {
    this.cleanup();
    this.progressSignal.set({ sung: 0, total: 0 });
    this.resultSignal.set(null);
    this.errorSignal.set(error);
    this.stateSignal.set('idle');
    this.clearSession();
  }

  private abortCalibration(): void {
    this.generation++;
    this.cleanup();
    this.progressSignal.set({ sung: 0, total: 0 });
    this.resultSignal.set(null);
    this.errorSignal.set(null);
    this.stateSignal.set('idle');
    this.clearSession();
  }

  private onCurrentSongChange(song: Song | null): void {
    const state = this.stateSignal();
    if (state !== 'calibrating' && state !== 'singing' && state !== 'paused') return;
    const activeId = this.sessionSong!.id;
    if (song && song.id === activeId) return;
    if (state === 'calibrating') {
      this.abortCalibration();
    } else {
      this.finalize();
    }
  }

  private cleanup(): void {
    this.clearInterval();
    this.mic.stop();
    this.clock.setAutoAdvance(true);
    this.levelSignal.set(0);
    this.voiceSignal.set(false);
    this.playerTouched = false;
  }

  private clearSession(): void {
    this.sessionSong = null;
    this.sessionTitle = '';
    this.sessionArtist = '';
    this.windows = [];
    this.samples = [];
    this.previousTime = 0;
    this.threshold = voiceThreshold([]);
    this.calibration = [];
    this.calibrationTicks = 0;
    this.evaluated = new Set<number>();
    this.sungClosed = new Set<number>();
  }
}

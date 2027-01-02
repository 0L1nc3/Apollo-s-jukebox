import { Injectable, OnDestroy, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Song, PlayMode } from '../models/song.model';
import { PlaybackQueueState, QueueEntry } from '../models/queue.model';
import { IAudioPlayer } from '../interfaces/audio-player.interface';
import { IPlaybackOrchestrator } from '../interfaces/playback-orchestrator.interface';
import { IAudioAnalyzer } from '../interfaces/audio-analyzer.interface';
import { IPlaybackClock, PlaybackSnapshot } from '../interfaces/playback-clock.interface';
import { IMetadataService } from '../interfaces/metadata-service.interface';
import { ISongRepository } from '../interfaces/song-repository.interface';
import { IPersistenceStore } from '../interfaces/persistence-store.interface';
import { METADATA_SERVICE, SONG_REPOSITORY, PERSISTENCE_STORE } from '../interfaces/tokens';
import { formatTime } from '../utils/lrc-utils';

let entrySeq = 0;

function nextEntryId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    entrySeq += 1;
    return `queue-${entrySeq}`;
  }
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

@Injectable({ providedIn: 'root' })
export class AudioService implements OnDestroy, IAudioPlayer, IPlaybackOrchestrator, IAudioAnalyzer, IPlaybackClock {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;

  private _currentSong = new BehaviorSubject<Song | null>(null);
  private _isPlaying = new BehaviorSubject<boolean>(false);
  private _playMode = new BehaviorSubject<PlayMode>('sequential');
  private _queue = new BehaviorSubject<PlaybackQueueState>({
    current: null,
    currentAutoIndex: -1,
    manual: [],
    auto: [],
  });
  private _frequencyData = new BehaviorSubject<Uint8Array>(new Uint8Array(0));
  private _currentTime = new BehaviorSubject<number>(0);
  private _duration = new BehaviorSubject<number>(0);
  private _volume = new BehaviorSubject<number>(0.8);

  private audioEl: HTMLAudioElement | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private sourceSongs: Song[] = [];
  private autoQueue: QueueEntry[] = [];
  private manualQueue: QueueEntry[] = [];
  private currentManualEntry: QueueEntry | null = null;
  private currentIndex = -1;
  private rafId: number | null = null;
  private freqOut = new Uint8Array(0);
  private mediaSessionSetup = false;
  private previousSong: Song | null = null;
  private playbackSongId: string | null = null;
  private loading = false;
  private loadGeneration = 0;
  private autoAdvance = true;

  private metadata = inject<IMetadataService>(METADATA_SERVICE);
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private persistence = inject<IPersistenceStore>(PERSISTENCE_STORE);

  readonly currentSong$: Observable<Song | null> = this._currentSong.asObservable();
  readonly isPlaying$: Observable<boolean> = this._isPlaying.asObservable();
  readonly playMode$: Observable<PlayMode> = this._playMode.asObservable();
  readonly queue$: Observable<PlaybackQueueState> = this._queue.asObservable();
  readonly frequencyData$: Observable<Uint8Array> = this._frequencyData.asObservable();
  readonly currentTime$: Observable<number> = this._currentTime.asObservable();
  readonly duration$: Observable<number> = this._duration.asObservable();
  readonly volume$: Observable<number> = this._volume.asObservable();

  get currentTimeValue(): number { return this._currentTime.value; }
  get durationValue(): number { return this._duration.value; }
  get isPlayingValue(): boolean { return this._isPlaying.value; }
  get frequencyDataValue(): Uint8Array { return this._frequencyData.value; }

  get playModeValue(): PlayMode { return this._playMode.value; }
  get volumeValue(): number { return this._volume.value; }
  get queueValue(): PlaybackQueueState { return this._queue.value; }

  snapshot(): PlaybackSnapshot {
    const songId = this.playbackSongId;
    if (this.loading || songId === null) {
      return { songId, time: 0, duration: 0, playing: false, ended: false };
    }
    const el = this.audioEl!;
    return {
      songId,
      time: el.currentTime,
      duration: Number.isFinite(el.duration) ? el.duration : 0,
      playing: !el.paused && !el.ended,
      ended: el.ended,
    };
  }

  setAutoAdvance(enabled: boolean): void {
    this.autoAdvance = enabled;
  }

  play(song: Song, allSongs: Song[]): void {
    void this.load(this.prepareQueue(song, allSongs));
  }

  loadPaused(song: Song, allSongs: Song[], startTime: number): void {
    void this.load(this.prepareQueue(song, allSongs), {
      autoplay: false,
      startAt: startTime,
    });
  }

  private prepareQueue(song: Song, allSongs: Song[]): Song {
    this.sourceSongs = allSongs.slice();
    this.manualQueue = [];
    this.currentManualEntry = null;
    this.autoQueue = this.buildAutoQueue(song, this.sourceSongs, this._playMode.value);
    this.currentIndex = this.autoQueue.findIndex((entry) => entry.song.id === song.id);
    if (this.currentIndex === -1) this.currentIndex = 0;
    this.syncQueue();
    const entry = this.autoQueue[this.currentIndex];
    return entry ? entry.song : song;
  }

  private buildAutoQueue(
    selected: Song,
    list: Song[],
    mode: PlayMode,
  ): QueueEntry[] {
    if (list.length === 0) {
      return [{ entryId: nextEntryId(), song: selected, source: 'auto' }];
    }
    let ordered: Song[];
    if (mode === 'loop-one') {
      ordered = [selected];
    } else if (mode === 'random') {
      const index = list.findIndex((s) => s.id === selected.id);
      const pool = list.slice();
      if (index >= 0) pool.splice(index, 1);
      ordered = [selected, ...shuffleInPlace(pool)];
    } else {
      ordered = list.slice();
      if (!ordered.some((s) => s.id === selected.id)) ordered.unshift(selected);
    }
    return ordered.map((song) => ({
      entryId: nextEntryId(),
      song,
      source: 'auto' as const,
    }));
  }

  private syncQueue(): void {
    this._queue.next({
      current: this._currentSong.value,
      currentAutoIndex: this.currentIndex,
      manual: this.manualQueue.slice(),
      auto: this.autoQueue.slice(),
    });
  }

  private playAutoAt(index: number): void {
    if (index < 0 || index >= this.autoQueue.length) return;
    this.currentIndex = index;
    this.currentManualEntry = null;
    this.syncQueue();
    void this.load(this.autoQueue[index].song);
  }

  private playManualHead(): void {
    const entry = this.manualQueue.shift();
    if (!entry) return;
    this.currentManualEntry = entry;
    this.syncQueue();
    void this.load(entry.song);
  }

  private async load(
    song: Song,
    options: { autoplay?: boolean; startAt?: number } = {},
  ): Promise<void> {
    const autoplay = options.autoplay !== false;
    const startAt = Math.max(0, options.startAt ?? 0);
    const generation = ++this.loadGeneration;
    this.playbackSongId = song.id;
    this.loading = true;
    this.cleanupAudio();

    const file = await this.resolveFile(song);
    if (generation !== this.loadGeneration) return;
    if (!file) {
      this.playbackSongId = null;
      this.loading = false;
      this._isPlaying.next(false);
      return;
    }

    if (!song.url) {
      song.url = URL.createObjectURL(file);
    }

    this.audioEl = new Audio(song.url);
    this.audioEl.volume = this._volume.value;
    this.audioEl.crossOrigin = 'anonymous';
    this.loading = false;

    if (!this.audioCtx) {
      this.audioCtx = new AudioContext();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
    }

    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }

    this.sourceNode = this.audioCtx.createMediaElementSource(this.audioEl);
    this.sourceNode.connect(this.analyser!);
    this.analyser!.connect(this.audioCtx.destination);

    this.audioEl.addEventListener('loadedmetadata', () => {
      this._duration.next(this.audioEl!.duration);
      if (!song.duration) song.duration = this.audioEl!.duration;
      if (!autoplay) {
        const duration = this.audioEl!.duration;
        const target = Number.isFinite(duration)
          ? Math.min(startAt, duration)
          : startAt;
        this.audioEl!.currentTime = Math.max(0, target);
        this._currentTime.next(this.audioEl!.currentTime);
      }
    });

    this.audioEl.addEventListener('timeupdate', () => {
      this._currentTime.next(this.audioEl!.currentTime);
    });

    this.audioEl.addEventListener('ended', () => this.onEnded());

    this.audioEl.addEventListener('error', () => {
      this._isPlaying.next(false);
      this.stopAnalysis();
    });

    this.previousSong = song;
    if (!autoplay) {
      this._isPlaying.next(false);
      this._currentSong.next(song);
      this._currentTime.next(startAt);
      this.syncQueue();
      this.setupMediaSession(song);
      void this.enrich(song, file);
      return;
    }
    this.audioEl.play().then(() => {
      this._isPlaying.next(true);
      this._currentSong.next(song);
      this._currentTime.next(0);
      this.syncQueue();
      this.startAnalysis();
      this.setupMediaSession(song);
      void this.enrich(song, file);
    }).catch(() => {
      this._isPlaying.next(false);
    });
  }

  async resolveFile(song: Song): Promise<File | null> {
    if (song.file) return song.file;
    if (song.fileHandle) {
      try {
        return await song.fileHandle.getFile();
      } catch {
        return null;
      }
    }
    return null;
  }

  private async enrich(song: Song, file: File): Promise<void> {
    if (song.processed && song.coverUrl) return;
    try {
      const meta = await this.metadata.extractMetadata(file);
      if (meta.title && !song.processed) song.title = meta.title;
      if (meta.artist && !song.processed) song.artist = meta.artist;
      if (meta.album && !song.processed) song.album = meta.album;
      if (meta.genre && !song.processed) song.genre = meta.genre;
      if (meta.year && !song.processed) song.year = meta.year;
      if (meta.duration && !song.duration) song.duration = meta.duration;
      if (meta.coverUrl && !song.coverUrl) song.coverUrl = meta.coverUrl;
      song.processed = true;
      this.songRepo.updateSong(song);
      this._currentSong.next(song);
      try {
        await this.persistence.saveSongMeta(song.id, {
          title: song.title,
          artist: song.artist,
          album: song.album,
          genre: song.genre,
          year: song.year ?? undefined,
          duration: song.duration,
          coverData: meta.coverData,
          coverType: meta.coverFormat,
        });
      } catch {
        /* best-effort */
      }
    } catch {
      song.processed = true;
    }
  }

  private onEnded(): void {
    if (!this.autoAdvance) {
      this._isPlaying.next(false);
      this.stopAnalysis();
      return;
    }
    if (this.manualQueue.length > 0) {
      this.playManualHead();
      return;
    }
    const mode = this._playMode.value;
    if (mode === 'loop-one') {
      if (this.audioEl) {
        this.audioEl.currentTime = 0;
        void this.audioEl.play();
      }
      return;
    }
    if (this.autoQueue.length === 0) return;
    if (mode === 'sequential') {
      if (this.currentIndex < this.autoQueue.length - 1) {
        this.playAutoAt(this.currentIndex + 1);
      } else {
        this._isPlaying.next(false);
      }
      return;
    }
    let nextIndex = (this.currentIndex + 1) % this.autoQueue.length;
    if (mode === 'random' && nextIndex === 0 && this.autoQueue.length > 1) {
      this.autoQueue = shuffleInPlace(this.autoQueue.slice());
      nextIndex = 0;
    }
    this.playAutoAt(nextIndex);
  }

  togglePlay(): void {
    if (!this.audioEl) return;
    if (this.audioEl.paused) {
      void this.audioCtx?.resume();
      void this.audioEl.play();
      this._isPlaying.next(true);
      this.startAnalysis();
    } else {
      this.audioEl.pause();
      this._isPlaying.next(false);
      this.stopAnalysis();
    }
    this.syncMediaSessionState();
  }

  next(): void {
    if (this.manualQueue.length > 0) {
      this.playManualHead();
      return;
    }
    if (this.autoQueue.length === 0) return;
    const mode = this._playMode.value;
    const nextIndex = this.currentIndex + 1;
    if (mode === 'sequential' && nextIndex >= this.autoQueue.length) return;
    this.playAutoAt(nextIndex % this.autoQueue.length);
  }

  prev(): void {
    if (this.autoQueue.length === 0 && this.manualQueue.length === 0) return;
    if (this.currentManualEntry) {
      this.playAutoAt(Math.max(0, this.currentIndex));
      return;
    }
    if (this.autoQueue.length === 0) return;
    const prevIndex =
      (this.currentIndex - 1 + this.autoQueue.length) % this.autoQueue.length;
    this.playAutoAt(prevIndex);
  }

  setPlayMode(mode: PlayMode): void {
    this._playMode.next(mode);
    if (mode === 'random' && this.autoQueue.length > 1) {
      const head = this.autoQueue.slice(0, this.currentIndex + 1);
      const tail = this.autoQueue.slice(this.currentIndex + 1);
      this.autoQueue = [...head, ...shuffleInPlace(tail)];
      this.syncQueue();
    }
  }

  addToQueue(song: Song): void {
    if (this.autoQueue.length === 0) {
      this.play(song, this.sourceSongs.length > 0 ? this.sourceSongs : [song]);
      return;
    }
    this.manualQueue.push({
      entryId: nextEntryId(),
      song,
      source: 'manual',
    });
    this.syncQueue();
  }

  removeFromQueue(entryId: string): void {
    const next = this.manualQueue.filter((entry) => entry.entryId !== entryId);
    if (next.length === this.manualQueue.length) return;
    this.manualQueue = next;
    this.syncQueue();
  }

  removeUpcoming(index: number): void {
    if (index <= this.currentIndex || index >= this.autoQueue.length) return;
    this.autoQueue = this.autoQueue.filter((_, i) => i !== index);
    this.syncQueue();
  }

  jumpTo(entryId: string): void {
    const index = this.manualQueue.findIndex((entry) => entry.entryId === entryId);
    if (index === -1) return;
    const [entry] = this.manualQueue.splice(index, 1);
    this.currentManualEntry = entry;
    this.syncQueue();
    void this.load(entry.song);
  }

  jumpToAuto(index: number): void {
    this.playAutoAt(index);
  }

  clearManualQueue(): void {
    if (this.manualQueue.length === 0) return;
    this.manualQueue = [];
    this.syncQueue();
  }

  setVolume(v: number): void {
    this._volume.next(v);
    if (this.audioEl) this.audioEl.volume = v;
  }

  seek(time: number): void {
    if (this.audioEl) this.audioEl.currentTime = time;
  }

  formatTime(s: number): string {
    return formatTime(s);
  }

  private setupMediaSession(song: Song): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.title ?? song.fileName,
      artist: song.artist ?? '',
      album: song.album ?? '',
    });
    if (this.mediaSessionSetup) return;
    this.mediaSessionSetup = true;
    navigator.mediaSession.setActionHandler('play', () => this.togglePlay());
    navigator.mediaSession.setActionHandler('pause', () => this.togglePlay());
    navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
    navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
    navigator.mediaSession.setActionHandler('seekbackward', () => this.seek(Math.max(0, this.currentTimeValue - 5)));
    navigator.mediaSession.setActionHandler('seekforward', () => this.seek(Math.min(this.durationValue, this.currentTimeValue + 5)));
  }

  private syncMediaSessionState(): void {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = this._isPlaying.value ? 'playing' : 'paused';
    }
  }

  private analyzerActive = false;

  setAnalyzerActive(active: boolean): void {
    this.analyzerActive = active;
    if (active && this._isPlaying.value) {
      this.startAnalysis();
    } else {
      this.stopAnalysis();
    }
  }

  private startAnalysis(): void {
    this.stopAnalysis();
    if (!this.analyzerActive) return;
    const update = () => {
      if (!this.analyser || !this.analyzerActive) return;
      const binCount = this.analyser.frequencyBinCount;
      if (this.freqOut.length !== binCount) {
        this.freqOut = new Uint8Array(binCount);
      }
      this.analyser.getByteFrequencyData(this.freqOut);
      this._frequencyData.next(this.freqOut);
      this.rafId = requestAnimationFrame(update);
    };
    update();
  }

  private stopAnalysis(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private cleanupAudio(): void {
    this.stopAnalysis();
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.previousSong?.url) {
      URL.revokeObjectURL(this.previousSong.url);
      this.previousSong.url = undefined;
    }
    this.previousSong = null;
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl.load();
    }
  }

  destroy(): void {
    this.cleanupAudio();
    if (this.analyser) this.analyser.disconnect();
    if (this.audioCtx) void this.audioCtx.close();
    this.audioCtx = null;
    this.analyser = null;
  }

  ngOnDestroy(): void {
    this.destroy();
  }
}
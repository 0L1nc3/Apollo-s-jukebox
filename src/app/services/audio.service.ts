import { Injectable, OnDestroy, inject } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Song, PlayMode } from '../models/song.model';
import { IAudioPlayer } from '../interfaces/audio-player.interface';
import { IPlaybackOrchestrator } from '../interfaces/playback-orchestrator.interface';
import { IAudioAnalyzer } from '../interfaces/audio-analyzer.interface';
import { IMetadataService } from '../interfaces/metadata-service.interface';
import { ISongRepository } from '../interfaces/song-repository.interface';
import { IPersistenceStore } from '../interfaces/persistence-store.interface';
import { METADATA_SERVICE, SONG_REPOSITORY, PERSISTENCE_STORE } from '../interfaces/tokens';
import { formatTime } from '../utils/lrc-utils';

@Injectable({ providedIn: 'root' })
export class AudioService implements OnDestroy, IAudioPlayer, IPlaybackOrchestrator, IAudioAnalyzer {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;

  private _currentSong = new BehaviorSubject<Song | null>(null);
  private _isPlaying = new BehaviorSubject<boolean>(false);
  private _playMode = new BehaviorSubject<PlayMode>('sequential');
  private _frequencyData = new BehaviorSubject<Uint8Array>(new Uint8Array(0));
  private _currentTime = new BehaviorSubject<number>(0);
  private _duration = new BehaviorSubject<number>(0);
  private _volume = new BehaviorSubject<number>(0.8);

  private audioEl: HTMLAudioElement | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private songs: Song[] = [];
  private currentIndex = -1;
  private rafId: number | null = null;
  private freqOut = new Uint8Array(0);
  private mediaSessionSetup = false;
  private previousSong: Song | null = null;

  private metadata = inject<IMetadataService>(METADATA_SERVICE);
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private persistence = inject<IPersistenceStore>(PERSISTENCE_STORE);

  readonly currentSong$: Observable<Song | null> = this._currentSong.asObservable();
  readonly isPlaying$: Observable<boolean> = this._isPlaying.asObservable();
  readonly playMode$: Observable<PlayMode> = this._playMode.asObservable();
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

  play(song: Song, allSongs: Song[]): void {
    this.songs = allSongs.slice();
    this.currentIndex = this.songs.findIndex((s) => s.id === song.id);
    if (this.currentIndex === -1) {
      this.songs.unshift({ ...song });
      this.currentIndex = 0;
    }
    void this.load(this.songs[this.currentIndex]);
  }

  private async load(song: Song): Promise<void> {
    this.cleanupAudio();

    const file = await this.resolveFile(song);
    if (!file) {
      this._isPlaying.next(false);
      return;
    }

    if (!song.url) {
      song.url = URL.createObjectURL(file);
    }

    this.audioEl = new Audio(song.url);
    this.audioEl.volume = this._volume.value;
    this.audioEl.crossOrigin = 'anonymous';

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
    this.audioEl.play().then(() => {
      this._isPlaying.next(true);
      this._currentSong.next(song);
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
    const mode = this._playMode.value;
    if (mode === 'loop-one') {
      if (this.audioEl) {
        this.audioEl.currentTime = 0;
        void this.audioEl.play();
      }
      return;
    }
    if (this.songs.length === 0) return;
    if (mode === 'random') {
      this.currentIndex = Math.floor(Math.random() * this.songs.length);
    } else if (mode === 'loop') {
      this.currentIndex = (this.currentIndex + 1) % this.songs.length;
    } else {
      if (this.currentIndex < this.songs.length - 1) {
        this.currentIndex++;
      } else {
        this._isPlaying.next(false);
        return;
      }
    }
    void this.load(this.songs[this.currentIndex]);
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
    if (this.songs.length === 0) return;
    const mode = this._playMode.value;
    if (mode === 'random') {
      this.currentIndex = Math.floor(Math.random() * this.songs.length);
    } else {
      this.currentIndex = (this.currentIndex + 1) % this.songs.length;
    }
    void this.load(this.songs[this.currentIndex]);
  }

  prev(): void {
    if (this.songs.length === 0) return;
    if (this._playMode.value === 'random') {
      this.currentIndex = Math.floor(Math.random() * this.songs.length);
    } else {
      this.currentIndex = (this.currentIndex - 1 + this.songs.length) % this.songs.length;
    }
    void this.load(this.songs[this.currentIndex]);
  }

  setPlayMode(mode: PlayMode): void {
    this._playMode.next(mode);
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
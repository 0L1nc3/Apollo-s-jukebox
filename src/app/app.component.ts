import { Component, inject, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FileLoaderComponent } from './components/file-loader/file-loader.component';
import { SongListComponent } from './components/song-list/song-list.component';
import { SpectrogramComponent } from './components/spectrogram/spectrogram.component';
import { LyricsDisplayComponent } from './components/lyrics-display/lyrics-display.component';
import { IAudioPlayer } from './interfaces/audio-player.interface';
import { IPlaybackOrchestrator } from './interfaces/playback-orchestrator.interface';
import { ISongRepository } from './interfaces/song-repository.interface';
import { ICacheStore } from './interfaces/cache-store.interface';
import { AUDIO_PLAYER, PLAYBACK_ORCHESTRATOR, SONG_REPOSITORY, CACHE_STORE } from './interfaces/tokens';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    FileLoaderComponent,
    SongListComponent,
    SpectrogramComponent,
    LyricsDisplayComponent,
  ],
  template: `
    <div class="app-shell">
      <header class="header">
        <div class="brand">
          <span class="brand-icon material-icons">mic</span>
          <h1>Apollo's jukebox</h1>
        </div>
        <app-file-loader />
        <span class="song-count"
          >{{ (songRepo.songs$ | async)?.length || 0 }} canciones</span
        >
      </header>

      <div class="controls-bar">
        <div class="np-wrap">
          @if (currentSong$ | async; as song) {
            <span class="np-title">{{ song.title }}</span>
            <span class="np-sep">—</span>
            <span class="np-artist">{{ song.artist }}</span>
          } @else {
            <span class="np-muted">Sin reproducción</span>
          }
        </div>

        <div class="transport">
          <button class="ctrl-btn" (click)="prev()" title="Anterior">
            <span class="material-icons">skip_previous</span>
          </button>
          <button
            class="ctrl-btn play-btn"
            (click)="togglePlay()"
            title="Play/Pause"
          >
            <span class="material-icons">{{
              (isPlaying$ | async) ? 'pause' : 'play_arrow'
            }}</span>
          </button>
          <button class="ctrl-btn" (click)="next()" title="Siguiente">
            <span class="material-icons">skip_next</span>
          </button>
        </div>

        <div class="mode-row">
          @for (m of modes; track m.value) {
            <button
              class="mode-btn"
              [class.active]="(playMode$ | async) === m.value"
              (click)="setMode(m.value)"
              [title]="m.label"
            >
              <span class="material-icons">{{ m.icon }}</span>
            </button>
          }
        </div>

        <div class="progress-row">
          <span class="time">{{ formatTime(currentTime$ | async) }}</span>
          <div class="seekbar" (click)="seek($event)">
            <div class="seek-fill" [style.width.%]="progress()"></div>
            <div class="seek-thumb" [style.left.%]="progress()"></div>
          </div>
          <span class="time">{{ formatTime(duration$ | async) }}</span>
        </div>

        <div class="vol-wrap">
          <span class="vol-icon material-icons">volume_up</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            [value]="(volume$ | async) ?? 0.8"
            (input)="setVolume($event)"
            class="vol-slider"
          />
        </div>
      </div>

      <main class="main">
        <section class="panel panel-list">
          <app-song-list />
        </section>

        <section class="panel panel-lyrics">
          <app-lyrics-display />
        </section>

        <aside class="panel panel-viz">
          <app-spectrogram />
        </aside>
      </main>
    </div>
  `,
  styles: [
    `
      .app-shell {
        display: flex;
        flex-direction: column;
        height: 100vh;
        background: #0a0a0a;
        color: #e0e0e0;
      }

      .header {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.4rem 1rem;
        background: #0d0d0d;
        border-bottom: 1px solid #1a1a1a;
        flex-shrink: 0;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        flex-shrink: 0;
      }
      .brand-icon {
        font-size: 1rem;
      }
      .brand h1 {
        margin: 0;
        font-size: 0.95rem;
        color: #dc143c;
        letter-spacing: 2px;
        font-weight: 800;
      }
      .brand-sub {
        font-size: 0.6rem;
        color: #555;
        text-transform: uppercase;
        margin-top: 2px;
      }
      .song-count {
        color: #555;
        font-size: 0.72rem;
        white-space: nowrap;
      }

      .controls-bar {
        display: flex;
        align-items: center;
        gap: 0.8rem;
        padding: 0.6rem 1.2rem;
        background: #0d0d0d;
        border-bottom: 1px solid #1a1a1a;
        flex-shrink: 0;
        min-height: 56px;
      }
      .np-wrap {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        min-width: 0;
        max-width: 280px;
        flex-shrink: 0;
      }
      .np-title {
        color: #fff;
        font-size: 1rem;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .np-sep {
        color: #444;
        font-size: 0.9rem;
      }
      .np-artist {
        color: #999;
        font-size: 0.95rem;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .np-muted {
        color: #555;
        font-size: 0.9rem;
      }

      .transport {
        display: flex;
        align-items: center;
        gap: 0.2rem;
        flex-shrink: 0;
      }
      .ctrl-btn {
        background: none;
        border: none;
        color: #aaa;
        cursor: pointer;
        padding: 0.4rem 0.5rem;
        border-radius: 6px;
        transition: all 0.2s;
        line-height: 1;
      }
      .ctrl-btn .material-icons {
        font-size: 1.6rem;
      }
      .ctrl-btn:hover {
        color: #fff;
        background: rgba(255, 255, 255, 0.08);
      }
      .play-btn .material-icons {
        font-size: 2rem;
        color: #dc143c;
      }
      .play-btn:hover {
        background: rgba(220, 20, 60, 0.15);
      }

      .mode-row {
        display: flex;
        gap: 2px;
        flex-shrink: 0;
      }
      .mode-btn {
        background: none;
        border: 1px solid transparent;
        color: #666;
        cursor: pointer;
        padding: 0.35rem 0.5rem;
        border-radius: 6px;
        transition: all 0.2s;
      }
      .mode-btn .material-icons {
        font-size: 1.2rem;
      }
      .mode-btn.active {
        color: #dc143c;
        border-color: #dc143c;
        background: rgba(220, 20, 60, 0.1);
      }
      .mode-btn:hover:not(.active) {
        color: #aaa;
      }

      .progress-row {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-width: 160px;
      }
      .time {
        color: #888;
        font-size: 0.82rem;
        font-variant-numeric: tabular-nums;
        min-width: 36px;
      }
      .seekbar {
        flex: 1;
        height: 8px;
        background: #333;
        border-radius: 4px;
        cursor: pointer;
        position: relative;
      }
      .seek-fill {
        height: 100%;
        background: linear-gradient(90deg, #8b0000, #dc143c);
        border-radius: 4px;
        transition: width 0.1s linear;
      }
      .seek-thumb {
        position: absolute;
        top: 50%;
        transform: translate(-50%, -50%);
        width: 16px;
        height: 16px;
        background: #dc143c;
        border-radius: 50%;
        opacity: 0;
        transition: opacity 0.2s;
      }
      .seekbar:hover .seek-thumb {
        opacity: 1;
      }

      .vol-wrap {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        flex-shrink: 0;
      }
      .vol-icon {
        font-size: 1.3rem;
        color: #888;
      }
      .vol-slider {
        width: 80px;
        accent-color: #dc143c;
        background: #333;
        height: 6px;
        border-radius: 3px;
      }
      .vol-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 16px;
        height: 16px;
        background: #dc143c;
        border-radius: 50%;
        cursor: pointer;
      }

      .main {
        flex: 1;
        display: flex;
        overflow: hidden;
      }
      .panel {
        overflow: hidden;
      }
      .panel-list {
        width: 30%;
        min-width: 220px;
        border-right: 1px solid #161616;
      }
      .panel-lyrics {
        width: 50%;
        min-width: 0;
        border-right: 1px solid #161616;
      }
      .panel-viz {
        width: 20%;
        min-width: 100px;
      }
    `,
  ],
})
export class AppComponent implements OnInit {
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private orchestrator = inject<IPlaybackOrchestrator>(PLAYBACK_ORCHESTRATOR);
  private cacheStore = inject<ICacheStore>(CACHE_STORE);
  protected songRepo = inject<ISongRepository>(SONG_REPOSITORY);

  async ngOnInit(): Promise<void> {
    const hasCache = await this.cacheStore.hasCachedSongs();
    if (hasCache) {
      const songs = await this.cacheStore.loadSongs();
      if (songs.length > 0) {
        this.songRepo.setSongs(songs);
      }
    }
  }

  currentSong$ = this.player.currentSong$;
  isPlaying$ = this.player.isPlaying$;
  playMode$ = this.orchestrator.playMode$;
  currentTime$ = this.player.currentTime$;
  duration$ = this.player.duration$;
  volume$ = this.player.volume$;

  modes = [
    { value: 'sequential' as const, label: 'Orden secuencial', icon: 'repeat' },
    { value: 'random' as const, label: 'Aleatorio', icon: 'shuffle' },
    { value: 'loop' as const, label: 'Repetir lista', icon: 'repeat' },
    { value: 'loop-one' as const, label: 'Repetir 1', icon: 'repeat_one' },
  ];

  togglePlay(): void {
    this.player.togglePlay();
  }
  next(): void {
    this.orchestrator.next();
  }
  prev(): void {
    this.orchestrator.prev();
  }
  setMode(m: any): void {
    this.orchestrator.setPlayMode(m);
  }
  setVolume(e: Event): void {
    this.player.setVolume(parseFloat((e.target as HTMLInputElement).value));
  }
  seek(e: MouseEvent): void {
    const bar = e.currentTarget as HTMLElement;
    const rect = bar.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    this.player.seek(pct * this.player.durationValue);
  }
  formatTime(s: number | null): string {
    return this.player.formatTime(s ?? 0);
  }
  progress(): number {
    const dur = this.player.durationValue;
    return dur > 0 ? (this.player.currentTimeValue / dur) * 100 : 0;
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboard(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable
    )
      return;

    switch (event.code) {
      case 'Space':
        event.preventDefault();
        this.togglePlay();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        this.player.seek(Math.max(0, this.player.currentTimeValue - 5));
        break;
      case 'ArrowRight':
        event.preventDefault();
        this.player.seek(
          Math.min(this.player.durationValue, this.player.currentTimeValue + 5),
        );
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.player.setVolume(Math.min(1, this.player.volumeValue + 0.05));
        break;
      case 'ArrowDown':
        event.preventDefault();
        this.player.setVolume(Math.max(0, this.player.volumeValue - 0.05));
        break;
      case 'MediaPlayPause':
        event.preventDefault();
        this.togglePlay();
        break;
      case 'MediaTrackPrevious':
      case 'MediaTrackNext':
        event.preventDefault();
        if (event.code === 'MediaTrackPrevious') this.prev();
        else this.next();
        break;
    }
  }
}

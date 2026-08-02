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
import { IColorPaletteService } from './interfaces/color-palette.interface';
import { IPreferencesService } from './interfaces/preferences.interface';
import { Song, PlayMode, ThemeName } from './models/song.model';
import { AUDIO_PLAYER, PLAYBACK_ORCHESTRATOR, SONG_REPOSITORY, CACHE_STORE, COLOR_PALETTE_SERVICE, PREFERENCES_SERVICE } from './interfaces/tokens';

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
        <div class="theme-bar" role="group" aria-label="Tema">
          <button
            class="theme-opt"
            [class.active]="resolveTheme() === 'dark'"
            (click)="setTheme('dark')"
            title="Modo oscuro"
          >
            <span class="material-icons">brightness_4</span>
          </button>
          <button
            class="theme-opt"
            [class.active]="resolveTheme() === 'light'"
            (click)="setTheme('light')"
            title="Modo claro"
          >
            <span class="material-icons">wb_sunny</span>
          </button>
          <button
            class="theme-opt"
            [class.active]="resolveTheme() === 'dynamic'"
            (click)="setTheme('dynamic')"
            title="Dinámico"
          >
            <span class="material-icons">auto_awesome</span>
          </button>
        </div>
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
        background: var(--bg-app);
        color: var(--text-high);
      }

      .header {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        padding: 0.4rem 1rem;
        background: var(--bg-header);
        border-bottom: 1px solid var(--border-default);
        flex-shrink: 0;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        flex-shrink: 0;
      }
      .brand-icon {
        font-size: var(--font-2xl);
      }
      .brand h1 {
        margin: 0;
        font-size: var(--font-xl);
        color: var(--brand);
        letter-spacing: 2px;
        font-weight: var(--font-w-extrabold);
      }
      .song-count {
        color: var(--text-faint);
        font-size: var(--font-sm);
        white-space: nowrap;
      }
      .theme-bar {
        margin-left: auto;
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 2px;
        background: var(--bg-surface);
        border: 1px solid var(--border-control);
        border-radius: 8px;
        flex-shrink: 0;
      }
      .theme-opt {
        background: none;
        border: none;
        color: var(--text-soft);
        cursor: pointer;
        padding: 0.3rem 0.55rem;
        border-radius: 6px;
        line-height: 1;
        transition: all 0.2s;
        display: flex;
        align-items: center;
      }
      .theme-opt:hover {
        color: var(--brand);
        background: var(--brand-tint-2);
      }
      .theme-opt.active {
        background: var(--brand);
        color: var(--brand-contrast);
      }

      .controls-bar {
        display: flex;
        align-items: center;
        gap: 0.8rem;
        padding: 0.6rem 1.2rem;
        background: var(--bg-controls);
        border-bottom: 1px solid var(--border-default);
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
        color: var(--text-high);
        font-size: var(--font-2xl);
        font-weight: var(--font-w-semibold);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .np-sep {
        color: var(--text-subtle);
        font-size: var(--font-lg);
      }
      .np-artist {
        color: var(--text-muted);
        font-size: var(--font-xl);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .np-muted {
        color: var(--text-faint);
        font-size: var(--font-lg);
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
        color: var(--text-soft);
        cursor: pointer;
        padding: 0.4rem 0.5rem;
        border-radius: 6px;
        transition: all 0.2s;
        line-height: 1;
      }
      .ctrl-btn .material-icons {
        font-size: var(--font-7xl);
      }
      .ctrl-btn:hover {
        color: var(--text-highest);
        background: var(--bg-hover);
      }
      .play-btn .material-icons {
        font-size: var(--font-8xl);
        color: var(--brand);
      }
      .play-btn:hover {
        background: var(--brand-tint-strong);
      }

      .mode-row {
        display: flex;
        gap: 2px;
        flex-shrink: 0;
      }
      .mode-btn {
        background: none;
        border: 1px solid transparent;
        color: var(--text-subtle);
        cursor: pointer;
        padding: 0.35rem 0.5rem;
        border-radius: 6px;
        transition: all 0.2s;
      }
      .mode-btn .material-icons {
        font-size: var(--font-4xl);
      }
      .mode-btn.active {
        color: var(--brand);
        border-color: var(--brand);
        background: var(--brand-tint-mid);
      }
      .mode-btn:hover:not(.active) {
        color: var(--text-soft);
      }

      .progress-row {
        flex: 1;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-width: 160px;
      }
      .time {
        color: var(--text-dim);
        font-size: var(--font-md);
        font-variant-numeric: tabular-nums;
        min-width: 36px;
      }
      .seekbar {
        flex: 1;
        height: 8px;
        background: var(--control-track);
        border-radius: 4px;
        cursor: pointer;
        position: relative;
      }
      .seek-fill {
        height: 100%;
        background: var(--gradient-seekbar);
        border-radius: 4px;
        transition: width 0.1s linear;
      }
      .seek-thumb {
        position: absolute;
        top: 50%;
        transform: translate(-50%, -50%);
        width: 16px;
        height: 16px;
        background: var(--brand);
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
        font-size: var(--font-5xl);
        color: var(--text-dim);
      }
      .vol-slider {
        width: 80px;
        accent-color: var(--brand);
        background: var(--control-track);
        height: 6px;
        border-radius: 3px;
      }
      .vol-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 16px;
        height: 16px;
        background: var(--brand);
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
        border-right: 1px solid var(--border-subtle);
      }
      .panel-lyrics {
        width: 50%;
        min-width: 0;
        border-right: 1px solid var(--border-subtle);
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
  private colorPalette = inject<IColorPaletteService>(COLOR_PALETTE_SERVICE);
  private preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);

  async ngOnInit(): Promise<void> {
    const savedTheme = this.preferences.loadTheme();
    if (savedTheme) this.setTheme(savedTheme);

    const savedVolume = this.preferences.loadVolume();
    if (savedVolume !== null) this.player.setVolume(savedVolume);

    const savedMode = this.preferences.loadPlayMode();
    if (savedMode) this.orchestrator.setPlayMode(savedMode);

    const hasCache = await this.cacheStore.hasCachedSongs();
    if (hasCache) {
      const songs = await this.cacheStore.loadSongs();
      if (songs.length > 0) {
        this.songRepo.setSongs(songs);
      }
    }
    this.player.currentSong$.subscribe((song) => this.onSongChanged(song));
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
  setMode(m: PlayMode): void {
    this.orchestrator.setPlayMode(m);
    this.preferences.savePlayMode(m);
  }
  setVolume(e: Event): void {
    this.setVolumeValue(parseFloat((e.target as HTMLInputElement).value));
  }
  private setVolumeValue(v: number): void {
    this.player.setVolume(v);
    this.preferences.saveVolume(v);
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

  isDarkTheme(): boolean {
    return this.resolveTheme() === 'dark';
  }

  resolveTheme(): string {
    const active = document.documentElement.getAttribute('data-theme');
    return active ? active : 'dark';
  }

  setTheme(theme: ThemeName): void {
    document.documentElement.setAttribute('data-theme', theme);
    this.preferences.saveTheme(theme);
    if (theme === 'dynamic') {
      this.applyDynamicPalette(this.activeSong);
    } else {
      this.colorPalette.clear();
    }
  }

  private activeSong: Song | null = null;

  private onSongChanged(song: Song | null): void {
    this.activeSong = song;
    if (this.resolveTheme() === 'dynamic') {
      this.applyDynamicPalette(song);
    }
  }

  private applyDynamicPalette(song: Song | null): void {
    const cover = song?.coverUrl;
    if (!cover) {
      this.colorPalette.clear();
      return;
    }
    this.colorPalette
      .loadFromUrl(cover)
      .then((palette) => this.colorPalette.apply(palette))
      .catch(() => this.colorPalette.clear());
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
      target.tagName === 'BUTTON' ||
      target.tagName === 'A' ||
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
        this.setVolumeValue(Math.min(1, this.player.volumeValue + 0.05));
        break;
      case 'ArrowDown':
        event.preventDefault();
        this.setVolumeValue(Math.max(0, this.player.volumeValue - 0.05));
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

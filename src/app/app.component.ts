import { Component, inject, OnInit, OnDestroy, HostListener, signal } from '@angular/core';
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
import { IPwaService } from './interfaces/pwa.interface';
import { Song, PlayMode, ThemeName, LanguageCode } from './models/song.model';
import { LANGUAGES, DEFAULT_LANGUAGE } from './models/language.model';
import {
  AUDIO_PLAYER,
  PLAYBACK_ORCHESTRATOR,
  SONG_REPOSITORY,
  CACHE_STORE,
  COLOR_PALETTE_SERVICE,
  PREFERENCES_SERVICE,
  PWA_SERVICE,
} from './interfaces/tokens';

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
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
})
export class AppComponent implements OnInit, OnDestroy {
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private orchestrator = inject<IPlaybackOrchestrator>(PLAYBACK_ORCHESTRATOR);
  private cacheStore = inject<ICacheStore>(CACHE_STORE);
  protected songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private colorPalette = inject<IColorPaletteService>(COLOR_PALETTE_SERVICE);
  private preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private pwa = inject<IPwaService>(PWA_SERVICE);

  protected isMobile = signal(false);
  protected mobilePanel = signal<'list' | 'lyrics' | 'viz'>('lyrics');
  protected cacheLoading = signal(false);
  protected cacheProgress = signal<{ done: number; total: number } | null>(null);
  protected languages = LANGUAGES;
  protected currentLanguage = signal<LanguageCode>(DEFAULT_LANGUAGE);
  protected canInstall$ = this.pwa.canInstall$;
  protected updateAvailable$ = this.pwa.updateAvailable$;
  protected iosInstallHint = this.pwa.iosInstallHint;
  private mqMobile: MediaQueryList | null = null;
  private mqMobileHandler: ((e: MediaQueryListEvent) => void) | null = null;

  async ngOnInit(): Promise<void> {
    this.currentLanguage.set(this.preferences.loadLanguage());

    const savedTheme = this.preferences.loadTheme();
    if (savedTheme) this.setTheme(savedTheme);

    const savedVolume = this.preferences.loadVolume();
    if (savedVolume !== null) this.player.setVolume(savedVolume);

    const savedMode = this.preferences.loadPlayMode();
    if (savedMode) this.orchestrator.setPlayMode(savedMode);

    const hasCache = await this.cacheStore.hasCachedSongs();
    if (hasCache) {
      this.cacheLoading.set(true);
      await this.cacheStore.loadSongs(
        (done, total) => this.cacheProgress.set({ done, total }),
        (batch) => this.songRepo.addSongs(batch),
      );
      this.cacheLoading.set(false);
      this.cacheProgress.set(null);
    }
    this.player.currentSong$.subscribe((song) => this.onSongChanged(song));

    this.mqMobile = window.matchMedia('(max-width: 767px)');
    this.isMobile.set(this.mqMobile.matches);
    this.mqMobileHandler = (e: MediaQueryListEvent) =>
      this.isMobile.set(e.matches);
    this.mqMobile.addEventListener('change', this.mqMobileHandler);
  }

  cachePct(): number {
    const p = this.cacheProgress();
    return p && p.total > 0 ? (p.done / p.total) * 100 : 0;
  }

  setMobilePanel(panel: 'list' | 'lyrics' | 'viz'): void {
    this.mobilePanel.set(panel);
  }

  setLanguage(e: Event): void {
    const code = (e.target as HTMLSelectElement).value as LanguageCode;
    this.currentLanguage.set(code);
    this.preferences.saveLanguage(code);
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
  installApp(): void {
    void this.pwa.install();
  }
  applyUpdate(): void {
    void this.pwa.applyUpdate();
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
    this.paletteRequest++;
    document.documentElement.setAttribute('data-theme', theme);
    this.preferences.saveTheme(theme);
    if (theme === 'dynamic') {
      this.applyDynamicPalette(this.activeSong);
    } else {
      this.colorPalette.clear();
    }
  }

  private activeSong: Song | null = null;

  private paletteRequest = 0;

  private onSongChanged(song: Song | null): void {
    this.activeSong = song;
    if (this.resolveTheme() === 'dynamic') {
      this.applyDynamicPalette(song);
    }
  }

  private applyDynamicPalette(song: Song | null): void {
    const request = ++this.paletteRequest;
    const cover = song?.coverUrl;
    if (!cover) {
      this.colorPalette.clear();
      return;
    }
    if (song?.palette) {
      this.colorPalette.apply(song.palette);
      return;
    }
    this.colorPalette
      .loadFromUrl(cover)
      .then((palette) => {
        if (request !== this.paletteRequest) return;
        if (this.resolveTheme() !== 'dynamic') return;
        if (this.activeSong?.id !== song?.id) return;
        this.colorPalette.apply(palette);
        if (song) void this.cacheStore.updateSongPalette(song.id, palette);
      })
      .catch(() => {
        if (request !== this.paletteRequest) return;
        if (this.resolveTheme() !== 'dynamic') return;
        if (this.activeSong?.id === song?.id) this.colorPalette.clear();
      });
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

  ngOnDestroy(): void {
    if (this.mqMobile && this.mqMobileHandler) {
      this.mqMobile.removeEventListener('change', this.mqMobileHandler);
    }
  }
}

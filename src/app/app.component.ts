import { Component, ElementRef, computed, inject, OnInit, OnDestroy, HostListener, signal, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { FileLoaderComponent } from './components/file-loader/file-loader.component';
import { supportsVolumeControl } from './utils/volume.util';
import { SongListComponent } from './components/song-list/song-list.component';
import { SpectrogramComponent } from './components/spectrogram/spectrogram.component';
import { LyricsDisplayComponent } from './components/lyrics-display/lyrics-display.component';
import { QueuePanelComponent } from './components/queue-panel/queue-panel.component';
import { LyricsBatchEmbedComponent } from './components/lyrics-batch-embed/lyrics-batch-embed.component';
import { KaraokePanelComponent } from './components/karaoke-panel/karaoke-panel.component';
import { KaraokeScorePopupComponent } from './components/karaoke-score-popup/karaoke-score-popup.component';
import { SeekBarComponent } from './components/seek-bar/seek-bar.component';
import { NowPlayingDirective } from './directives/now-playing.directive';
import { IAudioPlayer } from './interfaces/audio-player.interface';
import { IPlaybackOrchestrator } from './interfaces/playback-orchestrator.interface';
import { ISongRepository } from './interfaces/song-repository.interface';
import { IPersistenceStore } from './interfaces/persistence-store.interface';
import { IColorPaletteService } from './interfaces/color-palette.interface';
import { IPreferencesService } from './interfaces/preferences.interface';
import { IPwaService } from './interfaces/pwa.interface';
import { ICustomThemeService } from './interfaces/custom-theme.interface';
import { IBackgroundService } from './interfaces/background.interface';
import { IUiI18nService } from './i18n/i18n.interface';
import { IKaraokeSession } from './interfaces/karaoke-session.interface';
import { IWakeLockService } from './interfaces/wake-lock.interface';
import { Song, PlayMode, ThemeName, LanguageCode } from './models/song.model';
import { LANGUAGES } from './models/language.model';
import { CatalogService } from './services/catalog.service';
import { MetadataCacheService } from './services/metadata-cache.service';
import { SavedFolder } from './services/persistence-db';
import { ThemeCustomizerComponent } from './components/theme-customizer/theme-customizer.component';
import { adjustPanelWidths, PANEL_COLLAPSE, PANEL_DEFAULTS, PANEL_VIZ_MIN } from './panel-layout.util';
import {
  SHORTCUT_HELP_ITEMS,
  isButtonLikeTarget,
  isTextEntryTarget,
  shortcutActionFor,
} from './utils/keyboard-shortcuts.util';
import {
  RESUME_SAVE_INTERVAL_MS,
  ResumeState,
  ResumeViewState,
} from './utils/resume.util';
import { formatTime } from './utils/lrc-utils';
import {
  AUDIO_PLAYER,
  PLAYBACK_ORCHESTRATOR,
  SONG_REPOSITORY,
  PERSISTENCE_STORE,
  COLOR_PALETTE_SERVICE,
  CUSTOM_THEME_SERVICE,
  BACKGROUND_SERVICE,
  PREFERENCES_SERVICE,
  PWA_SERVICE,
  UI_I18N,
  KARAOKE_SESSION,
  WAKE_LOCK_SERVICE,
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
    QueuePanelComponent,
    ThemeCustomizerComponent,
    LyricsBatchEmbedComponent,
    KaraokePanelComponent,
    KaraokeScorePopupComponent,
    SeekBarComponent,
    NowPlayingDirective,
  ],
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
})
export class AppComponent implements OnInit, OnDestroy {
  private player = inject<IAudioPlayer>(AUDIO_PLAYER);
  private orchestrator = inject<IPlaybackOrchestrator>(PLAYBACK_ORCHESTRATOR);
  private persistence = inject<IPersistenceStore>(PERSISTENCE_STORE);
  protected songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private colorPalette = inject<IColorPaletteService>(COLOR_PALETTE_SERVICE);
  private customTheme = inject<ICustomThemeService>(CUSTOM_THEME_SERVICE);
  private background = inject<IBackgroundService>(BACKGROUND_SERVICE);
  private preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private pwa = inject<IPwaService>(PWA_SERVICE);
  private ui = inject<IUiI18nService>(UI_I18N);
  protected karaoke = inject<IKaraokeSession>(KARAOKE_SESSION);
  private wakeLock = inject<IWakeLockService>(WAKE_LOCK_SERVICE);
  private catalogService = inject(CatalogService);
  private metaCache = inject(MetadataCacheService);

  @ViewChild('themeCustomizer') private themeCustomizer?: ThemeCustomizerComponent;
  @ViewChild('spectrogram') private spectrogram?: SpectrogramComponent;
  @ViewChild('lyricsDisplay') private lyricsDisplay?: LyricsDisplayComponent;
  @ViewChild('fileLoader') private fileLoader?: FileLoaderComponent;
  @ViewChild('batchEmbed') private batchEmbed?: LyricsBatchEmbedComponent;
  @ViewChild('moreButton') private moreButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('shortcutsClose') private shortcutsClose?: ElementRef<HTMLButtonElement>;
  @ViewChild('songList') private songList?: SongListComponent;

  protected isMobile = signal(false);
  protected isCompact = signal(false);
  protected readonly isTablet = computed(() => this.isCompact() && !this.isMobile());
  protected isTabletNarrow = signal(false);
  protected isTouch = signal(false);
  protected moreOpen = signal(false);
  protected shortcutsOpen = signal(false);
  protected muted = signal(false);
  protected keepAwakeEnabled = signal(false);
  protected resumeOffer = signal<{
    song: Song;
    seconds: number;
    view: ResumeViewState;
  } | null>(null);
  protected volumeAdjustable = signal(true);
  protected shortcutHelp = SHORTCUT_HELP_ITEMS;
  protected mainView = signal<'player' | 'library'>('library');
  protected catalogState = signal<'ready' | 'noFolder' | 'noAudio' | 'permissionLost'>('noFolder');
  protected rightPanel = signal<'viz' | 'karaoke'>('viz');
  protected mobilePanel = signal<'list' | 'lyrics' | 'viz'>('lyrics');
  protected tabletQueueOpen = signal(false);
  protected listWidth = signal(PANEL_DEFAULTS.list);
  protected lyricsWidth = signal(PANEL_DEFAULTS.lyrics);
  protected vizWidth = computed(() => 100 - this.listWidth() - this.lyricsWidth());
  protected listCollapsed = signal(false);
  protected lyricsCollapsed = signal(false);
  private collapsedWidths = { list: PANEL_DEFAULTS.list, lyrics: PANEL_DEFAULTS.lyrics };
  protected languages = LANGUAGES;
  protected currentLanguage = this.ui.lang;
  protected canInstall$ = this.pwa.canInstall$;
  protected updateAvailable$ = this.pwa.updateAvailable$;
  protected iosInstallHint = this.pwa.iosInstallHint;
  protected themes: Array<{ value: ThemeName; icon: string; labelKey: string }> = [
    { value: 'dark', icon: 'brightness_4', labelKey: 'header.themeDark' },
    { value: 'light', icon: 'wb_sunny', labelKey: 'header.themeLight' },
    { value: 'dynamic', icon: 'auto_awesome', labelKey: 'header.themeDynamic' },
  ];
  private mqMobile: MediaQueryList | null = null;
  private mqMobileHandler: ((e: MediaQueryListEvent) => void) | null = null;
  private mqCompact: MediaQueryList | null = null;
  private mqCompactHandler: ((e: MediaQueryListEvent) => void) | null = null;
  private mqTabletNarrow: MediaQueryList | null = null;
  private mqTabletNarrowHandler: ((e: MediaQueryListEvent) => void) | null = null;
  private mqCoarse: MediaQueryList | null = null;
  private mqCoarseHandler: ((e: MediaQueryListEvent) => void) | null = null;

  async ngOnInit(): Promise<void> {
    this.mqMobile = window.matchMedia('(max-width: 767px)');
    this.isMobile.set(this.mqMobile.matches);
    this.mqMobileHandler = (e: MediaQueryListEvent) => this.isMobile.set(e.matches);
    this.mqMobile.addEventListener('change', this.mqMobileHandler);
    this.mqCompact = window.matchMedia('(max-width: 1023px)');
    this.isCompact.set(this.mqCompact.matches);
    this.mqCompactHandler = (e: MediaQueryListEvent) => this.isCompact.set(e.matches);
    this.mqCompact.addEventListener('change', this.mqCompactHandler);
    this.mqTabletNarrow = window.matchMedia(
      '(min-width: 768px) and (max-width: 799px) and (orientation: portrait)',
    );
    this.isTabletNarrow.set(this.mqTabletNarrow.matches);
    this.mqTabletNarrowHandler = (e: MediaQueryListEvent) =>
      this.isTabletNarrow.set(e.matches);
    this.mqTabletNarrow.addEventListener('change', this.mqTabletNarrowHandler);
    this.mqCoarse = window.matchMedia('(pointer: coarse)');
    this.isTouch.set(this.mqCoarse.matches);
    this.mqCoarseHandler = (e: MediaQueryListEvent) => this.isTouch.set(e.matches);
    this.mqCoarse.addEventListener('change', this.mqCoarseHandler);

    this.volumeAdjustable.set(supportsVolumeControl());
    this.keepAwakeEnabled.set(this.preferences.loadKeepAwake());
    const savedTheme = this.preferences.loadTheme();
    if (savedTheme) this.setTheme(savedTheme);
    else this.background.apply(this.resolveTheme());

    this.restoreVolume();

    const savedMode = this.preferences.loadPlayMode();
    if (savedMode) this.orchestrator.setPlayMode(savedMode);

    const layout = this.preferences.loadPanelLayout();
    if (layout) {
      this.listWidth.set(layout.list);
      this.lyricsWidth.set(layout.lyrics);
    }

    await this.restoreFolder();
    this.songSub = this.player.currentSong$.subscribe((song) =>
      this.onSongChanged(song),
    );
    this.timeSub = this.player.currentTime$.subscribe(() => {
      this.maybeSaveResume();
      this.syncWakeLock();
    });
    this.playingSub = this.player.isPlaying$.subscribe(() =>
      this.syncWakeLock(),
    );
    await this.maybeOfferResume();
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.syncWakeLock();

    window.addEventListener('pointermove', this.onResizeMove);
    window.addEventListener('pointerup', this.onResizeEnd);
    window.addEventListener('pointercancel', this.onResizeEnd);
  }

  private songSub?: Subscription;
  private timeSub?: Subscription;
  private playingSub?: Subscription;
  private resumePending: ResumeState | null = null;
  private resumeLastSavedAt = 0;
  private wakeLockActive = false;
  private onVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.maybeSaveResume(true);
    }
    this.syncWakeLock();
  };

  protected toggleKeepAwake(): void {
    const next = !this.keepAwakeEnabled();
    this.keepAwakeEnabled.set(next);
    this.preferences.saveKeepAwake(next);
    this.syncWakeLock();
  }

  private hasSyncedLyrics(song: Song | null): boolean {
    return !!song?.lrcTimings && song.lrcTimings.length > 0;
  }

  private shouldHoldWakeLock(): boolean {
    return (
      this.keepAwakeEnabled() &&
      document.visibilityState === 'visible' &&
      this.mainView() === 'player' &&
      this.player.isPlayingValue &&
      this.hasSyncedLyrics(this.activeSong)
    );
  }

  private syncWakeLock(): void {
    const shouldHold = this.shouldHoldWakeLock();
    if (shouldHold === this.wakeLockActive) return;
    this.wakeLockActive = shouldHold;
    if (shouldHold) void this.wakeLock.request();
    else void this.wakeLock.release();
  }

  private async maybeOfferResume(): Promise<void> {
    const saved = this.preferences.loadResumeState();
    if (!saved) return;
    const song = this.songRepo.songsValue.find(
      (item) => item.id === saved.songId,
    );
    if (!song) return;
    const file = await this.player.resolveFile(song);
    if (!file) return;
    this.resumeOffer.set({
      song,
      seconds: saved.seconds,
      view: saved.view,
    });
  }

  continueResume(): void {
    const offer = this.resumeOffer();
    if (!offer) return;
    this.resumeOffer.set(null);
    this.mainView.set(offer.view.mainView);
    this.mobilePanel.set(offer.view.mobilePanel);
    this.rightPanel.set(offer.view.rightPanel);
    if (offer.view.mainView === 'library') this.tabletQueueOpen.set(false);
    this.player.loadPaused(offer.song, this.songRepo.songsValue, offer.seconds);
  }

  dismissResume(): void {
    this.resumeOffer.set(null);
    this.resumePending = null;
    this.resumeLastSavedAt = 0;
    this.preferences.clearResumeState();
  }

  protected formatResumeTime(seconds: number): string {
    return formatTime(seconds);
  }

  private captureResumeState(): void {
    const song = this.activeSong;
    if (!song) return;
    this.resumePending = {
      songId: song.id,
      seconds: Math.max(0, Math.floor(this.player.currentTimeValue)),
      view: {
        mainView: this.mainView(),
        mobilePanel: this.mobilePanel(),
        rightPanel: this.rightPanel(),
      },
    };
  }

  private maybeSaveResume(force = false): void {
    this.captureResumeState();
    if (!this.resumePending) return;
    const now = Date.now();
    if (!force && now - this.resumeLastSavedAt < RESUME_SAVE_INTERVAL_MS) return;
    this.preferences.saveResumeState(this.resumePending);
    this.resumeLastSavedAt = now;
  }

  private async restoreFolder(): Promise<void> {
    const folder = await this.persistence.loadFolder();
    if (!folder) {
      this.catalogState.set('noFolder');
      return;
    }
    if (folder.handle) {
      const handle = folder.handle as FileSystemDirectoryHandle & {
        queryPermission?: (options: { mode: 'read' }) => Promise<string>;
      };
      if (typeof handle.queryPermission === 'function') {
        try {
          const state = await handle.queryPermission({ mode: 'read' });
          if (state && state !== 'granted') {
            this.catalogState.set('permissionLost');
            return;
          }
        } catch {
          this.catalogState.set('permissionLost');
          return;
        }
      }
    }
    await this.applyRestoredFolder(folder);
  }

  private async applyRestoredFolder(folder: SavedFolder): Promise<void> {
    const songs = await this.catalogService.restoreSongs(folder);
    const hydrated = await this.metaCache.hydrateSongs(songs);
    this.songRepo.setSongs(hydrated);
    this.catalogState.set(hydrated.length > 0 ? 'ready' : 'noAudio');
  }

  private previousVolume = 0.8;
  private currentVolume = 0.8;

  private restoreVolume(): void {
    const savedPrevious = this.preferences.loadPreviousVolume();
    this.previousVolume = savedPrevious !== null && savedPrevious > 0 ? savedPrevious : 0.8;
    this.currentVolume = this.player.volumeValue;
    this.muted.set(this.currentVolume <= 0);
    const savedVolume = this.preferences.loadVolume();
    if (savedVolume === null) return;
    if (savedVolume > 0) {
      this.currentVolume = savedVolume;
      this.previousVolume = savedVolume;
      this.muted.set(false);
      this.player.setVolume(savedVolume);
      this.preferences.savePreviousVolume(savedVolume);
    } else {
      this.currentVolume = 0;
      this.muted.set(true);
      this.player.setVolume(0);
      this.preferences.savePreviousVolume(this.previousVolume);
    }
  }

  toggleMute(): void {
    if (!this.muted()) {
      if (this.currentVolume > 0) this.previousVolume = this.currentVolume;
      this.currentVolume = 0;
      this.muted.set(true);
      this.preferences.savePreviousVolume(this.previousVolume);
      this.preferences.saveVolume(0);
      this.player.setVolume(0);
      return;
    }
    const restore = this.previousVolume > 0 ? this.previousVolume : 0.8;
    this.previousVolume = restore;
    this.currentVolume = restore;
    this.muted.set(false);
    this.preferences.savePreviousVolume(restore);
    this.preferences.saveVolume(restore);
    this.player.setVolume(restore);
  }

  protected onFolderApplied(count: number): void {
    this.catalogState.set(count > 0 ? 'ready' : 'noAudio');
  }

  protected chooseFolderFromEmpty(): void {
    this.fileLoader?.pickFolder();
  }

  protected async reauthorizeFolder(): Promise<void> {
    const folder = await this.persistence.loadFolder();
    const handle = folder?.handle as
      | (FileSystemDirectoryHandle & {
          requestPermission?: (options: { mode: 'read' }) => Promise<string>;
        })
      | undefined;
    if (!folder || !handle) return;
    try {
      const state = await handle.requestPermission?.({ mode: 'read' });
      if (state && state !== 'granted') return;
    } catch {
      return;
    }
    await this.applyRestoredFolder(folder);
  }

  setMobilePanel(panel: 'list' | 'lyrics' | 'viz'): void {
    if (this.mobilePanel() === panel) return;
    this.mobilePanel.set(panel);
    if (panel === 'lyrics') {
      this.lyricsDisplay?.centerActiveLine();
    } else if (panel === 'viz') {
      this.spectrogram?.refresh();
    }
    this.maybeSaveResume();
  }

  setMainView(view: 'player' | 'library'): void {
    this.mainView.set(view);
    if (view === 'library') this.tabletQueueOpen.set(false);
    this.maybeSaveResume();
    this.syncWakeLock();
  }

  toggleTabletQueue(): void {
    if (!this.isTablet()) return;
    this.tabletQueueOpen.update((open) => !open);
  }

  closeTabletQueue(): void {
    this.tabletQueueOpen.set(false);
  }

  protected openMore(): void {
    this.moreOpen.set(true);
  }

  protected closeMore(): void {
    if (!this.moreOpen()) return;
    this.moreOpen.set(false);
    this.moreButton?.nativeElement.focus();
  }

  protected openShortcuts(): void {
    this.shortcutsOpen.set(true);
    Promise.resolve().then(() => this.shortcutsClose?.nativeElement.focus());
  }

  protected closeShortcuts(): void {
    if (!this.shortcutsOpen()) return;
    this.shortcutsOpen.set(false);
  }

  protected openShortcutsFromMore(): void {
    this.closeMore();
    this.openShortcuts();
  }

  protected openBackgroundFromMore(): void {
    this.closeMore();
    this.themeCustomizer?.openModal();
  }

  protected openBatchFromMore(): void {
    this.closeMore();
    this.batchEmbed?.openModal();
  }

  protected installFromMore(): void {
    this.closeMore();
    this.installApp();
  }

  protected changeFolderFromMore(): void {
    this.closeMore();
    this.fileLoader?.pickFolder();
  }

  protected refreshFolderFromMore(): void {
    this.closeMore();
    void this.fileLoader?.refresh();
  }

  setRightPanel(panel: 'viz' | 'karaoke'): void {
    this.rightPanel.set(panel);
    if (panel === 'viz') this.spectrogram?.refresh();
    this.maybeSaveResume();
  }

  startResize(divider: 0 | 1, e: PointerEvent): void {
    if (this.isMobile()) return;
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
    }
    this.resizeState = {
      divider,
      startX: e.clientX,
      mainWidth: handle.parentElement?.clientWidth ?? window.innerWidth,
      startList: this.listWidth(),
      startLyrics: this.lyricsWidth(),
    };
    document.body.style.userSelect = 'none';
  }

  resetPanels(e: Event): void {
    e.preventDefault();
    this.listWidth.set(PANEL_DEFAULTS.list);
    this.lyricsWidth.set(PANEL_DEFAULTS.lyrics);
    this.preferences.savePanelLayout(PANEL_DEFAULTS);
  }

  onResizeKeydown(divider: 0 | 1, e: KeyboardEvent): void {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (this.isTouch() || this.isMobile()) return;
    e.preventDefault();
    const delta = e.key === 'ArrowLeft' ? -2 : 2;
    const next = adjustPanelWidths(
      { list: this.listWidth(), lyrics: this.lyricsWidth() },
      divider,
      delta,
    );
    this.listWidth.set(next.list);
    this.lyricsWidth.set(next.lyrics);
    this.preferences.savePanelLayout({ list: next.list, lyrics: next.lyrics });
  }

  collapsePanel(which: 'list' | 'lyrics'): void {
    if (which === 'list') {
      if (this.listCollapsed()) return;
      this.collapsedWidths.list = this.listWidth();
      this.listCollapsed.set(true);
    } else {
      if (this.lyricsCollapsed()) return;
      this.collapsedWidths.lyrics = this.lyricsWidth();
      this.lyricsCollapsed.set(true);
    }
  }

  expandPanel(which: 'list' | 'lyrics'): void {
    if (which === 'list') {
      if (!this.listCollapsed()) return;
      this.listCollapsed.set(false);
      this.listWidth.set(this.collapsedWidths.list);
    } else {
      if (!this.lyricsCollapsed()) return;
      this.lyricsCollapsed.set(false);
      this.lyricsWidth.set(this.collapsedWidths.lyrics);
    }
    this.preferences.savePanelLayout({
      list: this.listWidth(),
      lyrics: this.lyricsWidth(),
    });
  }

  private resizeState: {
    divider: 0 | 1;
    startX: number;
    mainWidth: number;
    startList: number;
    startLyrics: number;
  } | null = null;

  private onResizeMove = (e: PointerEvent): void => {
    const st = this.resizeState;
    if (!st) return;
    const deltaPct = ((e.clientX - st.startX) / st.mainWidth) * 100;
    const next = adjustPanelWidths(
      { list: st.startList, lyrics: st.startLyrics },
      st.divider,
      deltaPct,
    );
    this.listWidth.set(next.list);
    this.lyricsWidth.set(next.lyrics);
    if (st.divider === 0 && next.list < PANEL_COLLAPSE && !this.listCollapsed()) {
      this.collapsedWidths.list = st.startList;
      this.listCollapsed.set(true);
    }
    if (st.divider === 1 && next.lyrics < PANEL_COLLAPSE && !this.lyricsCollapsed()) {
      this.collapsedWidths.lyrics = st.startLyrics;
      this.lyricsCollapsed.set(true);
    }
  };

  private onResizeEnd = (e: PointerEvent): void => {
    if (!this.resizeState) return;
    this.resizeState = null;
    document.body.style.userSelect = '';
    this.preferences.savePanelLayout({
      list: this.listWidth(),
      lyrics: this.lyricsWidth(),
    });
  };

  setLanguage(e: Event): void {
    const code = (e.target as HTMLSelectElement).value as LanguageCode;
    this.ui.setLang(code);
    this.preferences.saveLanguage(code);
  }

  t(key: string, params?: Record<string, string | number>): string {
    return this.ui.t(key, params);
  }

  currentSong$ = this.player.currentSong$;
  isPlaying$ = this.player.isPlaying$;
  playMode$ = this.orchestrator.playMode$;
  currentTime$ = this.player.currentTime$;
  duration$ = this.player.duration$;
  volume$ = this.player.volume$;

  modes = [
    { value: 'random' as const, labelKey: 'controls.modeRandom', icon: 'shuffle' },
    { value: 'loop' as const, labelKey: 'controls.modeLoop', icon: 'repeat' },
    { value: 'loop-one' as const, labelKey: 'controls.modeLoopOne', icon: 'repeat_one' },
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
    const next = this.orchestrator.playModeValue === m ? 'sequential' : m;
    this.orchestrator.setPlayMode(next);
    this.preferences.savePlayMode(next);
  }
  setVolume(e: Event): void {
    this.setVolumeValue(parseFloat((e.target as HTMLInputElement).value));
  }
  private setVolumeValue(v: number): void {
    if (!Number.isFinite(v)) return;
    const next = Math.min(1, Math.max(0, v));
    this.currentVolume = next;
    if (next > 0) {
      this.previousVolume = next;
      this.muted.set(false);
      this.preferences.savePreviousVolume(next);
    } else {
      this.muted.set(true);
      this.preferences.savePreviousVolume(this.previousVolume);
    }
    this.player.setVolume(next);
    this.preferences.saveVolume(next);
  }
  formatTime(s: number | null): string {
    return this.player.formatTime(s ?? 0);
  }

  isDarkTheme(): boolean {
    return this.resolveTheme() === 'dark';
  }

  resolveTheme(): ThemeName {
    const active = document.documentElement.getAttribute('data-theme');
    if (active === 'light' || active === 'dynamic') return active;
    return 'dark';
  }

  setTheme(theme: ThemeName): void {
    const next: ThemeName = theme === 'custom' ? 'dark' : theme;
    this.paletteRequest++;
    document.documentElement.setAttribute('data-theme', next);
    this.preferences.saveTheme(next);
    this.customTheme.clear();
    if (next === 'dynamic') {
      this.applyDynamicPalette(this.activeSong);
    } else {
      this.colorPalette.clear();
    }
    this.background.apply(next);
  }

  private activeSong: Song | null = null;

  private paletteRequest = 0;

  private onSongChanged(song: Song | null): void {
    this.activeSong = song;
    if (this.resolveTheme() === 'dynamic') {
      this.applyDynamicPalette(song);
    }
    this.captureResumeState();
    this.syncWakeLock();
  }

  private applyDynamicPalette(song: Song | null): void {
    const request = ++this.paletteRequest;
    const cover = song?.coverUrl;
    if (!cover) {
      this.colorPalette.clear();
      this.background.apply('dynamic');
      return;
    }
    if (song?.palette) {
      this.colorPalette.apply(song.palette);
      this.background.apply('dynamic');
      return;
    }
    this.colorPalette
      .loadFromUrl(cover)
      .then((palette) => {
        if (request !== this.paletteRequest) return;
        if (this.resolveTheme() !== 'dynamic') return;
        if (this.activeSong?.id !== song?.id) return;
        this.colorPalette.apply(palette);
        this.background.apply('dynamic');
        if (song) {
          song.palette = palette;
          void this.persistence.updateSongMeta(song.id, { palette });
        }
      })
      .catch(() => {
        if (request !== this.paletteRequest) return;
        if (this.resolveTheme() !== 'dynamic') return;
        if (this.activeSong?.id === song?.id) {
          this.colorPalette.clear();
          this.background.apply('dynamic');
        }
      });
  }
  @HostListener('document:keydown', ['$event'])
  handleKeyboard(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.shortcutsOpen()) {
        event.preventDefault();
        this.closeShortcuts();
        return;
      }
      if (this.moreOpen()) {
        event.preventDefault();
        this.closeMore();
        return;
      }
    }
    if (this.karaoke.result()) return;
    if (document.querySelector('[aria-modal="true"]')) return;
    if (isTextEntryTarget(event.target) || isButtonLikeTarget(event.target)) return;
    const action = shortcutActionFor(event);
    if (!action) return;
    event.preventDefault();
    switch (action) {
      case 'playPause':
        this.togglePlay();
        break;
      case 'mute':
        this.toggleMute();
        break;
      case 'search':
        this.setMainView('library');
        this.songList?.focusSearch();
        break;
      case 'next':
        this.next();
        break;
      case 'prev':
        this.prev();
        break;
      case 'seekBack':
        this.player.seek(Math.max(0, this.player.currentTimeValue - 5));
        break;
      case 'seekForward':
        this.player.seek(
          Math.min(this.player.durationValue, this.player.currentTimeValue + 5),
        );
        break;
      case 'volumeUp':
        this.setVolumeValue(Math.min(1, this.currentVolume + 0.05));
        break;
      case 'volumeDown':
        this.setVolumeValue(Math.max(0, this.currentVolume - 0.05));
        break;
      case 'help':
        this.openShortcuts();
        break;
    }
  }

  ngOnDestroy(): void {
    this.songSub?.unsubscribe();
    this.timeSub?.unsubscribe();
    this.playingSub?.unsubscribe();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.wakeLockActive = false;
    void this.wakeLock.release();
    if (this.mqMobile && this.mqMobileHandler) {
      this.mqMobile.removeEventListener('change', this.mqMobileHandler);
    }
    if (this.mqCompact && this.mqCompactHandler) {
      this.mqCompact.removeEventListener('change', this.mqCompactHandler);
    }
    if (this.mqTabletNarrow && this.mqTabletNarrowHandler) {
      this.mqTabletNarrow.removeEventListener('change', this.mqTabletNarrowHandler);
    }
    if (this.mqCoarse && this.mqCoarseHandler) {
      this.mqCoarse.removeEventListener('change', this.mqCoarseHandler);
    }
    window.removeEventListener('pointermove', this.onResizeMove);
    window.removeEventListener('pointerup', this.onResizeEnd);
    window.removeEventListener('pointercancel', this.onResizeEnd);
  }
}

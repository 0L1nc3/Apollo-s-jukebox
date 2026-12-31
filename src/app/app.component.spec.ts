import { TestBed, ComponentFixture } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { AppComponent } from './app.component';
import { KaraokeScorePopupComponent } from './components/karaoke-score-popup/karaoke-score-popup.component';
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
import { CatalogService } from './services/catalog.service';
import { MetadataCacheService } from './services/metadata-cache.service';
import { makeSong } from './testing/test-helpers';

@Component({ selector: 'app-file-loader', standalone: true, template: '' })
class StubFileLoaderComponent {
  @Input() compact = false;
  @Output() folderApplied = new EventEmitter<number>();
  notice = signal('');
  picked = 0;
  refreshed = 0;
  pickFolder(): void {
    this.picked++;
  }
  refresh(): void {
    this.refreshed++;
  }
}

@Component({ selector: 'app-theme-customizer', standalone: true, template: '' })
class StubThemeCustomizerComponent {
  @Input() activeTheme: unknown = null;
  @Input() showTrigger = true;
  opened = 0;
  openModal(): void {
    this.opened++;
  }
}

@Component({ selector: 'app-lyrics-batch-embed', standalone: true, template: '' })
class StubLyricsBatchEmbedComponent {
  @Input() showTrigger = true;
  opened = 0;
  openModal(): void {
    this.opened++;
  }
}

@Component({
  selector: 'app-song-list',
  standalone: true,
  template: '<div class="stub-song-scroll" style="height: 40px; overflow-y: auto"><div style="height: 400px"></div></div>',
})
class StubSongListComponent {
  @Input() catalogState = 'noFolder';
  @Output() collapse = new EventEmitter<void>();
  @Output() chooseFolder = new EventEmitter<void>();
  @Output() reauthorizeFolder = new EventEmitter<void>();
  focusCalls = 0;
  focusSearch(): void {
    this.focusCalls++;
  }
}

@Component({ selector: 'app-queue-panel', standalone: true, template: '' })
class StubQueuePanelComponent {
  @Input() dismissible = false;
  @Output() dismiss = new EventEmitter<void>();
}

@Component({ selector: 'app-lyrics-display', standalone: true, template: '' })
class StubLyricsDisplayComponent {
  @Output() collapse = new EventEmitter<void>();
  centerCalls = 0;
  centerActiveLine(): void {
    this.centerCalls++;
  }
}

@Component({ selector: 'app-spectrogram', standalone: true, template: '' })
class StubSpectrogramComponent {
  static created = 0;
  static destroyed = 0;
  static last: StubSpectrogramComponent | null = null;
  refreshCalls = 0;

  constructor() {
    StubSpectrogramComponent.created++;
    StubSpectrogramComponent.last = this;
  }

  refresh(): void {
    this.refreshCalls++;
  }

  ngOnDestroy(): void {
    StubSpectrogramComponent.destroyed++;
  }
}

@Component({ selector: 'app-karaoke-panel', standalone: true, template: '' })
class StubKaraokePanelComponent {}

@Component({ selector: 'app-seek-bar', standalone: true, template: '' })
class StubSeekBarComponent {}

describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let component: any;
  let player: any;
  let orchestrator: any;
  let songRepo: any;
  let persistence: any;
  let prefs: any;
  let customTheme: any;
  let bg: any;
  let pwa: any;
  let ui: any;
  let catalog: any;
  let metaCache: any;
  let karaoke: any;
  let wakeLock: any;
  let currentSong$: BehaviorSubject<any>;

  beforeEach(async () => {
    currentSong$ = new BehaviorSubject<any>(null);
    StubSpectrogramComponent.created = 0;
    StubSpectrogramComponent.destroyed = 0;
    StubSpectrogramComponent.last = null;
    player = {
      currentSong$,
      isPlaying$: new BehaviorSubject(false),
      currentTime$: new BehaviorSubject(10),
      duration$: new BehaviorSubject(100),
      volume$: new BehaviorSubject(0.8),
      currentTimeValue: 10,
      durationValue: 100,
      volumeValue: 0.8,
      isPlayingValue: false,
      setVolume: jasmine.createSpy('setVolume'),
      play: jasmine.createSpy('play'),
      loadPaused: jasmine.createSpy('loadPaused'),
      togglePlay: jasmine.createSpy('togglePlay'),
      seek: jasmine.createSpy('seek'),
      formatTime: (s: number | null) => `${s ?? 0}s`,
      resolveFile: jasmine
        .createSpy('resolveFile')
        .and.resolveTo(new File(['x'], 'song.mp3')),
    };
    orchestrator = {
      playMode$: new BehaviorSubject('sequential'),
      playModeValue: 'sequential',
      next: jasmine.createSpy('next'),
      prev: jasmine.createSpy('prev'),
      setPlayMode: jasmine.createSpy('setPlayMode'),
    };
    songRepo = {
      songs$: new BehaviorSubject<any[]>([]),
      songsValue: [],
      setSongs: jasmine.createSpy('setSongs'),
    };
    persistence = { loadFolder: jasmine.createSpy('loadFolder').and.resolveTo(null) };
    prefs = {
      loadTheme: jasmine.createSpy('loadTheme').and.returnValue(null),
      saveTheme: jasmine.createSpy('saveTheme'),
      loadVolume: jasmine.createSpy('loadVolume').and.returnValue(0.5),
      saveVolume: jasmine.createSpy('saveVolume'),
      loadPreviousVolume: jasmine.createSpy('loadPreviousVolume').and.returnValue(null),
      savePreviousVolume: jasmine.createSpy('savePreviousVolume'),
      loadPlayMode: jasmine.createSpy('loadPlayMode').and.returnValue('loop'),
      savePlayMode: jasmine.createSpy('savePlayMode'),
      loadPanelLayout: jasmine.createSpy('loadPanelLayout').and.returnValue({ list: 40, lyrics: 30 }),
      savePanelLayout: jasmine.createSpy('savePanelLayout'),
      saveLanguage: jasmine.createSpy('saveLanguage'),
      loadCustomTheme: jasmine.createSpy('loadCustomTheme').and.returnValue(null),
      loadResumeState: jasmine.createSpy('loadResumeState').and.returnValue(null),
      saveResumeState: jasmine.createSpy('saveResumeState'),
      clearResumeState: jasmine.createSpy('clearResumeState'),
      loadKeepAwake: jasmine.createSpy('loadKeepAwake').and.returnValue(false),
      saveKeepAwake: jasmine.createSpy('saveKeepAwake'),
    };
    wakeLock = {
      request: jasmine.createSpy('request').and.resolveTo(),
      release: jasmine.createSpy('release').and.resolveTo(),
    };
    customTheme = {
      loadStored: jasmine.createSpy('loadStored').and.returnValue({}),
      apply: jasmine.createSpy('apply'),
      clear: jasmine.createSpy('clear'),
    };
    bg = { apply: jasmine.createSpy('apply') };
    pwa = {
      canInstall$: new BehaviorSubject(false),
      updateAvailable$: new BehaviorSubject(false),
      iosInstallHint: false,
      install: jasmine.createSpy('install').and.resolveTo(),
      activateUpdate: jasmine.createSpy('activateUpdate').and.resolveTo(),
      applyUpdate: jasmine.createSpy('applyUpdate').and.resolveTo(),
    };
    ui = { lang: () => 'en', t: (k: string) => k, setLang: jasmine.createSpy('setLang') };
    catalog = { restoreSongs: jasmine.createSpy('restoreSongs').and.resolveTo([]) };
    metaCache = { hydrateSongs: jasmine.createSpy('hydrateSongs').and.callFake(async (s: any[]) => s) };
    karaoke = {
      state: () => 'idle',
      error: () => null,
      level: () => 0,
      voice: () => false,
      progress: () => ({ sung: 0, total: 0 }),
      result: signal<any>(null),
      canStart: () => false,
      start: jasmine.createSpy('start').and.resolveTo(),
      finish: jasmine.createSpy('finish'),
      cancel: jasmine.createSpy('cancel'),
      dismiss: jasmine.createSpy('dismiss'),
    };

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        { provide: AUDIO_PLAYER, useValue: player },
        { provide: PLAYBACK_ORCHESTRATOR, useValue: orchestrator },
        { provide: SONG_REPOSITORY, useValue: songRepo },
        { provide: PERSISTENCE_STORE, useValue: persistence },
        { provide: COLOR_PALETTE_SERVICE, useValue: { extract: () => Promise.resolve(null), clear: jasmine.createSpy('clear'), get: () => null } },
        { provide: CUSTOM_THEME_SERVICE, useValue: customTheme },
        { provide: BACKGROUND_SERVICE, useValue: bg },
        { provide: PREFERENCES_SERVICE, useValue: prefs },
        { provide: PWA_SERVICE, useValue: pwa },
        { provide: UI_I18N, useValue: ui },
        { provide: CatalogService, useValue: catalog },
        { provide: MetadataCacheService, useValue: metaCache },
        { provide: KARAOKE_SESSION, useValue: karaoke },
        { provide: WAKE_LOCK_SERVICE, useValue: wakeLock },
      ],
    })
      .overrideComponent(AppComponent, {
        set: {
          imports: [
            CommonModule,
            StubFileLoaderComponent,
            StubThemeCustomizerComponent,
            StubLyricsBatchEmbedComponent,
            StubSongListComponent,
            StubQueuePanelComponent,
            StubLyricsDisplayComponent,
            StubSpectrogramComponent,
            StubKaraokePanelComponent,
            StubSeekBarComponent,
            KaraokeScorePopupComponent,
          ],
          schemas: [NO_ERRORS_SCHEMA],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
  });

  it('ngOnInit restores preferences, layout and folder', async () => {
    const songs = [makeSong({ id: '1' })];
    persistence.loadFolder.and.resolveTo({ id: 'default', catalog: [] });
    catalog.restoreSongs.and.resolveTo(songs);
    metaCache.hydrateSongs.and.resolveTo(songs);

    await component.ngOnInit();

    expect(player.setVolume).toHaveBeenCalledWith(0.5);
    expect(orchestrator.setPlayMode).toHaveBeenCalledWith('loop');
    expect(component.listWidth()).toBe(40);
    expect(component.lyricsWidth()).toBe(30);
    expect(component.vizWidth()).toBe(30);
    expect(songRepo.setSongs).toHaveBeenCalledWith(songs);
    expect(bg.apply).toHaveBeenCalled();
  });

  it('ngOnInit without saved folder does not restore songs', async () => {
    persistence.loadFolder.and.resolveTo(null);
    await component.ngOnInit();
    expect(songRepo.setSongs).not.toHaveBeenCalled();
  });

  it('ngOnInit applies saved theme', async () => {
    prefs.loadTheme.and.returnValue('light');
    await component.ngOnInit();
    expect(prefs.saveTheme).toHaveBeenCalledWith('light');
  });

  it('setMobilePanel changes active panel', () => {
    component.setMobilePanel('list');
    expect(component.mobilePanel()).toBe('list');
    component.setMobilePanel('viz');
    expect(component.mobilePanel()).toBe('viz');
  });

  it('setMainView toggles between cover and list', () => {
    expect(component.mainView()).toBe('library');
    component.setMainView('player');
    expect(component.mainView()).toBe('player');
    component.setMainView('library');
    expect(component.mainView()).toBe('library');
  });

  it('setRightPanel switches panels without cancelling karaoke', () => {
    const refreshSpy = jasmine.createSpy('refresh');
    (component as any).spectrogram = { refresh: refreshSpy };
    expect(component.rightPanel()).toBe('viz');
    component.setRightPanel('karaoke');
    expect(component.rightPanel()).toBe('karaoke');
    expect(refreshSpy).not.toHaveBeenCalled();
    component.setMainView('player');
    component.setRightPanel('viz');
    expect(component.rightPanel()).toBe('viz');
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(karaoke.cancel).not.toHaveBeenCalled();
  });

  it('switches to karaoke without destroying the visualizer and refreshes it on return', () => {
    fixture.detectChanges();
    component.isMobile.set(false);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const spectrogramEl = host.querySelector('app-spectrogram') as HTMLElement;
    const karaokeEl = host.querySelector('app-karaoke-panel') as HTMLElement;
    const tabs = Array.from(host.querySelectorAll('.right-tab')) as HTMLButtonElement[];
    const spectrogram = StubSpectrogramComponent.last!;

    expect(tabs).toHaveSize(2);
    expect(spectrogramEl.hidden).toBeFalse();
    expect(karaokeEl.hidden).toBeTrue();
    expect(StubSpectrogramComponent.created).toBe(1);

    tabs[1].click();
    fixture.detectChanges();
    expect(spectrogramEl.hidden).toBeTrue();
    expect(karaokeEl.hidden).toBeFalse();
    expect(StubSpectrogramComponent.created).toBe(1);
    expect(StubSpectrogramComponent.destroyed).toBe(0);
    expect(karaoke.cancel).not.toHaveBeenCalled();

    (component as any).spectrogram = spectrogram;
    tabs[0].click();
    fixture.detectChanges();
    expect(spectrogramEl.hidden).toBeFalse();
    expect(karaokeEl.hidden).toBeTrue();
    expect(spectrogram.refreshCalls).toBe(1);
    expect(StubSpectrogramComponent.created).toBe(1);
    expect(StubSpectrogramComponent.destroyed).toBe(0);
    expect(karaoke.cancel).not.toHaveBeenCalled();
  });

  it('shows the result popup on any tab and blocks shortcuts while open', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();

    karaoke.result.set({
      score: 80,
      sungLines: 1,
      totalLines: 2,
      sung: [true, false],
      title: 'Title',
      artist: 'Artist',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();

    component.setMainView('player');
    component.setRightPanel('karaoke');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();

    const preventDefault = jasmine.createSpy('preventDefault');
    component.handleKeyboard({
      code: 'Space',
      target: document.body,
      preventDefault,
    } as unknown as KeyboardEvent);
    component.handleKeyboard({
      code: 'ArrowLeft',
      target: document.body,
      preventDefault,
    } as unknown as KeyboardEvent);
    expect(player.togglePlay).not.toHaveBeenCalled();
    expect(player.seek).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('setTheme saves and applies per theme and falls back custom to dark', () => {
    component.setTheme('dark');
    expect(prefs.saveTheme).toHaveBeenCalledWith('dark');
    expect(customTheme.clear).toHaveBeenCalled();
    expect(bg.apply).toHaveBeenCalled();

    customTheme.clear.calls.reset();
    bg.apply.calls.reset();
    component.setTheme('custom');
    expect(prefs.saveTheme).toHaveBeenCalledWith('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(customTheme.clear).toHaveBeenCalled();
    expect(customTheme.apply).not.toHaveBeenCalled();
    expect(bg.apply).toHaveBeenCalledWith('dark');
  });

  it('setLanguage delegates to UI i18n', () => {
    component.setLanguage({ target: { value: 'es' } } as unknown as Event);
    expect(ui.setLang).toHaveBeenCalledWith('es');
  });

  it('collapsePanel and expandPanel update state and persist layout', () => {
    component.listWidth.set(35);
    component.lyricsWidth.set(35);
    component.collapsePanel('list');
    expect(component.listCollapsed()).toBeTrue();
    component.expandPanel('list');
    expect(component.listCollapsed()).toBeFalse();
    expect(component.listWidth()).toBe(35);
    expect(prefs.savePanelLayout).toHaveBeenCalled();

    component.collapsePanel('lyrics');
    expect(component.lyricsCollapsed()).toBeTrue();
    component.expandPanel('lyrics');
    expect(component.lyricsCollapsed()).toBeFalse();
  });

  it('resetPanels restores defaults and persists', () => {
    component.listWidth.set(10);
    component.lyricsWidth.set(10);
    component.resetPanels(new Event('dblclick'));
    expect(component.listWidth()).toBeGreaterThan(10);
    expect(component.lyricsWidth()).toBeGreaterThan(10);
    expect(prefs.savePanelLayout).toHaveBeenCalled();
  });

  it('vizWidth is the complement of list and lyrics to 100%', () => {
    component.listWidth.set(25);
    component.lyricsWidth.set(35);
    expect(component.vizWidth()).toBe(40);

    component.listWidth.set(40);
    component.lyricsWidth.set(40);
    expect(component.vizWidth()).toBe(20);
  });

  it('controls delegate to player/orchestrator', () => {
    component.togglePlay();
    component.next();
    component.prev();
    component.setMode('random');
    expect(player.togglePlay).toHaveBeenCalled();
    expect(orchestrator.next).toHaveBeenCalled();
    expect(orchestrator.prev).toHaveBeenCalled();
    expect(orchestrator.setPlayMode).toHaveBeenCalled();
  });

  it('setVolume saves and applies volume', () => {
    component.setVolume({ target: { value: '0.3' } } as unknown as Event);
    expect(player.setVolume).toHaveBeenCalledWith(0.3);
    expect(prefs.saveVolume).toHaveBeenCalledWith(0.3);
  });

  it('installApp and applyUpdate delegate to pwa', async () => {
    component.installApp();
    component.applyUpdate();
    expect(pwa.install).toHaveBeenCalled();
    expect(pwa.applyUpdate).toHaveBeenCalled();
  });

  it('formatTime works and the progress row renders the seek bar', () => {
    expect(component.formatTime(12)).toBe('12s');
    fixture.detectChanges();
    const row = (fixture.nativeElement as HTMLElement).querySelector('.progress-row');
    expect(row?.querySelector('app-seek-bar')).not.toBeNull();
  });

  it('onSongChanged handles non-dynamic theme without error', () => {
    component.setTheme('dark');
    (component as any).onSongChanged(makeSong());
    expect(bg.apply).toHaveBeenCalled();
  });

  it('isDarkTheme and resolveTheme', () => {
    component.setTheme('dark');
    expect(component.isDarkTheme()).toBeTrue();
    expect(component.resolveTheme()).toBe('dark');
  });

  it('setMode toggles to sequential on same mode', () => {
    orchestrator.playModeValue = 'random';
    component.setMode('random' as any);
    expect(orchestrator.setPlayMode).toHaveBeenCalledWith('sequential');
  });

  it('collapsePanel does not repeat if already collapsed', () => {
    component.collapsePanel('list');
    prefs.savePanelLayout.calls.reset();
    component.collapsePanel('list');
    expect(component.listCollapsed()).toBeTrue();
  });

  describe('touch targets and resize separators (U04)', () => {
    it('hides panel separators on touch devices and keeps them focusable on desktop', () => {
      fixture.detectChanges();
      component.setMainView('player');
      component.isMobile.set(false);
      component.isCompact.set(false);
      component.isTouch.set(false);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      let handles = Array.from(host.querySelectorAll('.resize-handle')) as HTMLElement[];
      expect(handles.length).toBe(2);
      expect(handles.every((h) => h.getAttribute('role') === 'separator')).toBeTrue();
      expect(handles.every((h) => h.getAttribute('tabindex') === '0')).toBeTrue();

      component.isTouch.set(true);
      fixture.detectChanges();
      handles = Array.from(host.querySelectorAll('.resize-handle')) as HTMLElement[];
      expect(handles.length).toBe(0);
    });

    it('resizes panels with arrow keys and ignores other keys or touch', () => {
      component.listWidth.set(40);
      component.lyricsWidth.set(30);
      prefs.savePanelLayout.calls.reset();
      const prevent = jasmine.createSpy('preventDefault');

      component.onResizeKeydown(0, { key: 'ArrowRight', preventDefault: prevent } as any);
      expect(prevent).toHaveBeenCalled();
      expect(component.listWidth()).toBe(42);
      expect(component.lyricsWidth()).toBe(28);
      expect(prefs.savePanelLayout).toHaveBeenCalledWith({ list: 42, lyrics: 28 });

      component.onResizeKeydown(1, { key: 'ArrowLeft', preventDefault: prevent } as any);
      expect(component.lyricsWidth()).toBe(26);

      prefs.savePanelLayout.calls.reset();
      component.onResizeKeydown(0, { key: 'Enter', preventDefault: prevent } as any);
      expect(prefs.savePanelLayout).not.toHaveBeenCalled();

      component.isTouch.set(true);
      component.onResizeKeydown(0, { key: 'ArrowRight', preventDefault: prevent } as any);
      expect(component.listWidth()).toBe(42);
    });
  });

  describe('compact header (U02)', () => {
    let host: HTMLElement;

    const openSheet = (): HTMLElement => {
      fixture.detectChanges();
      (component as any).isCompact.set(true);
      fixture.detectChanges();
      host = fixture.nativeElement as HTMLElement;
      const more = host.querySelector('.more-btn') as HTMLButtonElement;
      more.focus();
      more.click();
      fixture.detectChanges();
      return host.querySelector('.more-sheet') as HTMLElement;
    };

    const actionByText = (key: string): HTMLButtonElement =>
      Array.from(host.querySelectorAll('.more-action')).find((b) =>
        b.textContent?.includes(key),
      ) as HTMLButtonElement;

    it('shows the compact header with logo, folder and More, and hides desktop controls', () => {
      fixture.detectChanges();
      (component as any).isCompact.set(true);
      fixture.detectChanges();
      host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('.header')?.classList.contains('compact')).toBeTrue();
      expect(host.querySelector('.brand-logo')).not.toBeNull();
      expect(host.querySelector('app-file-loader')).not.toBeNull();
      expect(host.querySelector('.more-btn')).not.toBeNull();
      expect(host.querySelector('.theme-bar')).toBeNull();
      expect(host.querySelector('.song-count')).toBeNull();
    });

    it('keeps the desktop header unchanged at >=1024px', () => {
      fixture.detectChanges();
      (component as any).isCompact.set(false);
      fixture.detectChanges();
      host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('.header')?.classList.contains('compact')).toBeFalse();
      expect(host.querySelector('.more-btn')).toBeNull();
      expect(host.querySelector('.lang-select')).not.toBeNull();
      expect(host.querySelector('.theme-bar')).not.toBeNull();
      expect(host.querySelector('.song-count')).toBeNull();
      const themeBar = host.querySelector('.theme-bar') as HTMLElement;
      expect(themeBar.getAttribute('aria-label')).toBe('header.theme');
      const fileLoader = fixture.debugElement.query((de) => de.componentInstance instanceof StubFileLoaderComponent).componentInstance as StubFileLoaderComponent;
      const theme = fixture.debugElement.query((de) => de.componentInstance instanceof StubThemeCustomizerComponent).componentInstance as StubThemeCustomizerComponent;
      const batch = fixture.debugElement.query((de) => de.componentInstance instanceof StubLyricsBatchEmbedComponent).componentInstance as StubLyricsBatchEmbedComponent;
      expect(fileLoader.compact).toBeFalse();
      expect(theme.showTrigger).toBeTrue();
      expect(batch.showTrigger).toBeTrue();
    });

    it('opens the More sheet and closes it with Escape, backdrop click and close button, returning focus', () => {
      const sheet = openSheet();
      expect(sheet).not.toBeNull();
      const more = host.querySelector('.more-btn') as HTMLButtonElement;
      expect(more.getAttribute('aria-expanded')).toBe('true');
      expect(sheet.getAttribute('role')).toBe('dialog');
      expect(sheet.getAttribute('aria-modal')).toBe('true');

      (host.querySelector('.more-close') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(host.querySelector('.more-sheet')).toBeNull();
      expect(document.activeElement).toBe(more);

      openSheet();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(host.querySelector('.more-sheet')).toBeNull();
      expect(document.activeElement).toBe(host.querySelector('.more-btn'));

      openSheet();
      host.querySelector('.more-backdrop')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();
      expect(host.querySelector('.more-sheet')).toBeNull();
      expect(document.activeElement).toBe(host.querySelector('.more-btn'));
    });

    it('does not close focus or escape behavior from the sheet content click', () => {
      const sheet = openSheet();
      sheet.click();
      fixture.detectChanges();
      expect(host.querySelector('.more-sheet')).not.toBeNull();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      expect(host.querySelector('.more-sheet')).toBeNull();
    });

    it('runs language, theme, background, batch, install and folder actions from the sheet', () => {
      pwa.canInstall$.next(true);
      let sheet = openSheet();
      const select = sheet.querySelector('#more-language') as HTMLSelectElement;
      select.value = 'es';
      select.dispatchEvent(new Event('change'));
      expect(ui.setLang).toHaveBeenCalledWith('es');
      expect(prefs.saveLanguage).toHaveBeenCalledWith('es');

      const themeButtons = Array.from(sheet.querySelectorAll('.more-theme')) as HTMLButtonElement[];
      expect(themeButtons.length).toBe(3);
      themeButtons[1].click();
      expect(prefs.saveTheme).toHaveBeenCalledWith('light');
      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
      fixture.detectChanges();
      expect(themeButtons[1].getAttribute('aria-pressed')).toBe('true');
      expect(themeButtons[0].getAttribute('aria-pressed')).toBe('false');
      expect(themeButtons[1].querySelector('.active-check')).not.toBeNull();
      document.documentElement.removeAttribute('data-theme');

      const theme = fixture.debugElement.query((de) => de.componentInstance instanceof StubThemeCustomizerComponent).componentInstance as StubThemeCustomizerComponent;
      const batch = fixture.debugElement.query((de) => de.componentInstance instanceof StubLyricsBatchEmbedComponent).componentInstance as StubLyricsBatchEmbedComponent;
      const fileLoader = fixture.debugElement.query((de) => de.componentInstance instanceof StubFileLoaderComponent).componentInstance as StubFileLoaderComponent;

      actionByText('header.background').click();
      fixture.detectChanges();
      expect(theme.opened).toBe(1);
      expect(host.querySelector('.more-sheet')).toBeNull();

      sheet = openSheet();
      actionByText('batch.title').click();
      fixture.detectChanges();
      expect(batch.opened).toBe(1);
      expect(host.querySelector('.more-sheet')).toBeNull();

      sheet = openSheet();
      actionByText('common.install').click();
      fixture.detectChanges();
      expect(pwa.install).toHaveBeenCalled();
      expect(host.querySelector('.more-sheet')).toBeNull();

      sheet = openSheet();
      actionByText('fileloader.changeFolder').click();
      fixture.detectChanges();
      expect(fileLoader.picked).toBe(1);
      expect(host.querySelector('.more-sheet')).toBeNull();

      sheet = openSheet();
      actionByText('fileloader.refresh').click();
      fixture.detectChanges();
      expect(fileLoader.refreshed).toBe(1);
      expect(host.querySelector('.more-sheet')).toBeNull();
    });
  });

  describe('mobile player tabs (U05)', () => {
    const stubViewport = (mobile: boolean, compact: boolean): void => {
      spyOn(window, 'matchMedia').and.callFake((query: string) => ({
        matches: query.includes('767')
          ? mobile
          : query.includes('1023')
            ? compact
            : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList);
    };

    const render = async (): Promise<HTMLElement> => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('defaults to lyrics on mobile and switches panels without recreating components', async () => {
      stubViewport(true, true);
      const host = await render();
      component.setMainView('player');
      fixture.detectChanges();

      const tabs = Array.from(host.querySelectorAll('.mobile-tabs .mob-tab')) as HTMLButtonElement[];
      expect(tabs.length).toBe(3);
      expect(tabs[0].textContent).toContain('tabs.lyrics');
      expect(tabs[1].textContent).toContain('tabs.viz');
      expect(tabs[2].textContent).toContain('tabs.queue');
      expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);

      const player = host.querySelector('.player-page') as HTMLElement;
      const queuePanel = player.querySelector('.panel-queue') as HTMLElement;
      const lyricsPanel = player.querySelector('.panel-lyrics') as HTMLElement;
      const vizPanel = player.querySelector('.panel-viz') as HTMLElement;
      const spectrogramEl = host.querySelector('app-spectrogram') as HTMLElement;
      const karaokeEl = host.querySelector('app-karaoke-panel') as HTMLElement;
      const lyricsEl = host.querySelector('app-lyrics-display') as HTMLElement;
      const lyrics = fixture.debugElement.query(
        (de) => de.componentInstance instanceof StubLyricsDisplayComponent,
      ).componentInstance as StubLyricsDisplayComponent;

      expect(lyricsPanel.classList.contains('hidden')).toBeFalse();
      expect(vizPanel.classList.contains('hidden')).toBeTrue();
      expect(queuePanel.classList.contains('hidden')).toBeTrue();
      expect(StubSpectrogramComponent.created).toBe(1);

      tabs[1].click();
      fixture.detectChanges();
      expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
      expect(lyricsPanel.classList.contains('hidden')).toBeTrue();
      expect(vizPanel.classList.contains('hidden')).toBeFalse();
      expect(StubSpectrogramComponent.created).toBe(1);
      expect(host.querySelector('app-spectrogram')).toBe(spectrogramEl);

      tabs[2].click();
      fixture.detectChanges();
      expect(queuePanel.classList.contains('hidden')).toBeFalse();
      expect(vizPanel.classList.contains('hidden')).toBeTrue();
      expect(host.querySelector('app-queue-panel')).not.toBeNull();
      expect(host.querySelector('app-queue-panel')).toBe(player.querySelector('app-queue-panel'));

      tabs[0].click();
      fixture.detectChanges();
      expect(lyricsPanel.classList.contains('hidden')).toBeFalse();
      expect(host.querySelector('app-lyrics-display')).toBe(lyricsEl);
      expect(lyrics.centerCalls).toBe(1);
      expect(StubSpectrogramComponent.created).toBe(1);
      expect(StubSpectrogramComponent.destroyed).toBe(0);
      expect(karaokeEl).not.toBeNull();
    });

    it('refreshes the cover when returning to the visual tab', async () => {
      stubViewport(true, true);
      const host = await render();
      component.setMainView('player');
      fixture.detectChanges();
      const spectrogram = StubSpectrogramComponent.last!;
      const tabs = Array.from(host.querySelectorAll('.mobile-tabs .mob-tab')) as HTMLButtonElement[];

      tabs[1].click();
      fixture.detectChanges();
      expect(spectrogram.refreshCalls).toBe(1);

      tabs[0].click();
      fixture.detectChanges();
      tabs[1].click();
      fixture.detectChanges();
      expect(spectrogram.refreshCalls).toBe(2);
      expect(component.mobilePanel()).toBe('viz');
    });

    it('shows all three panels on desktop', async () => {
      stubViewport(false, false);
      const host = await render();
      component.setMainView('player');
      fixture.detectChanges();
      const panels = Array.from(host.querySelectorAll('.player-page > .panel')) as HTMLElement[];
      expect(panels.length).toBe(3);
      expect(panels.some((p) => p.classList.contains('hidden'))).toBeFalse();
      expect(host.querySelector('.mobile-tabs')).not.toBeNull();
    });

    it('disables the visualizer/karaoke switch on phones and keeps both enabled on tablets', async () => {
      stubViewport(true, true);
      const host = await render();
      component.setMainView('player');
      fixture.detectChanges();
      component.mobilePanel.set('viz');
      component.rightPanel.set('karaoke');
      fixture.detectChanges();

      const rightTabs = Array.from(host.querySelectorAll('.right-tab')) as HTMLButtonElement[];
      expect(rightTabs.length).toBe(2);
      expect(rightTabs.every((tab) => tab.disabled)).toBeTrue();
      const spectrogramEl = host.querySelector('app-spectrogram') as HTMLElement;
      const karaokeEl = host.querySelector('app-karaoke-panel') as HTMLElement;
      expect(spectrogramEl.hidden).toBeFalse();
      expect(karaokeEl.hidden).toBeTrue();

      component.isMobile.set(false);
      fixture.detectChanges();
      expect(rightTabs.every((tab) => tab.disabled)).toBeFalse();
      expect(spectrogramEl.hidden).toBeTrue();
      expect(karaokeEl.hidden).toBeFalse();
      rightTabs[0].click();
      fixture.detectChanges();
      expect(component.rightPanel()).toBe('viz');
      expect(spectrogramEl.hidden).toBeFalse();
      expect(karaokeEl.hidden).toBeTrue();
    });
  });

  describe('folder states (U08)', () => {
    it('enters the no-compatible-audio state for an empty restored folder', async () => {
      persistence.loadFolder.and.resolveTo({ id: 'default', catalog: [] });
      catalog.restoreSongs.and.resolveTo([]);
      await component.ngOnInit();
      expect(component.catalogState()).toBe('noAudio');
    });

    it('offers to reauthorize when saved folder permission is lost and restores afterwards', async () => {
      let permission = 'denied';
      const handle = {
        queryPermission: jasmine.createSpy('queryPermission').and.callFake(() => Promise.resolve(permission)),
        requestPermission: jasmine.createSpy('requestPermission').and.callFake(() => {
          permission = 'granted';
          return Promise.resolve('granted');
        }),
      };
      const songs = [makeSong({ id: '1' })];
      persistence.loadFolder.and.resolveTo({
        id: 'default',
        name: 'Music',
        handle,
        catalog: [{ id: '1', fileName: 'a.mp3', relativePath: 'a.mp3' }],
      });
      catalog.restoreSongs.and.resolveTo(songs);
      metaCache.hydrateSongs.and.resolveTo(songs);

      await component.ngOnInit();
      expect(component.catalogState()).toBe('permissionLost');
      expect(catalog.restoreSongs).not.toHaveBeenCalled();

      await component.reauthorizeFolder();
      expect(handle.requestPermission).toHaveBeenCalledWith({ mode: 'read' });
      expect(catalog.restoreSongs).toHaveBeenCalledWith(
        jasmine.objectContaining({ name: 'Music' }),
      );
      expect(songRepo.setSongs).toHaveBeenCalledWith(songs);
      expect(component.catalogState()).toBe('ready');
    });

    it('wires empty-state actions to the folder picker and updates state when a folder is applied', () => {
      fixture.detectChanges();
      const fileLoader = fixture.debugElement.query(
        (de) => de.componentInstance instanceof StubFileLoaderComponent,
      ).componentInstance as StubFileLoaderComponent;
      const songList = fixture.debugElement.query(
        (de) => de.componentInstance instanceof StubSongListComponent,
      ).componentInstance as StubSongListComponent;

      songList.chooseFolder.emit();
      expect(fileLoader.picked).toBe(1);
      fileLoader.folderApplied.emit(0);
      fixture.detectChanges();
      expect(component.catalogState()).toBe('noAudio');
      expect(songList.catalogState).toBe('noAudio');
      fileLoader.folderApplied.emit(3);
      fixture.detectChanges();
      expect(component.catalogState()).toBe('ready');
      expect(songList.catalogState).toBe('ready');
    });
  });

  describe('library scroll position (U07)', () => {
    it('keeps the list scroll position and instance when visiting the player and returning', () => {
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const list = host.querySelector('.stub-song-scroll') as HTMLElement;
      list.scrollTop = 120;
      expect(list.scrollTop).toBe(120);

      component.setMainView('player');
      fixture.detectChanges();
      component.setMainView('library');
      fixture.detectChanges();
      expect(host.querySelector('.stub-song-scroll')).toBe(list);
      expect(list.scrollTop).toBe(120);
    });
  });

  describe('tablet layout (U06)', () => {
    const stubView = (opts: {
      mobile?: boolean;
      compact?: boolean;
      narrow?: boolean;
    }): void => {
      spyOn(window, 'matchMedia').and.callFake((query: string) => ({
        matches: query.includes('orientation: portrait')
          ? !!opts.narrow
          : query.includes('max-width: 767px')
            ? !!opts.mobile
            : query.includes('max-width: 1023px')
              ? !!opts.compact
              : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList);
    };

    const render = async (): Promise<HTMLElement> => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('uses two columns and keeps desktop saved widths untouched on tablet', async () => {
      stubView({ compact: true });
      const host = await render();
      component.setMainView('player');
      component.listWidth.set(41);
      component.lyricsWidth.set(29);
      prefs.savePanelLayout.calls.reset();
      fixture.detectChanges();

      expect(component.isTablet()).toBeTrue();
      const player = host.querySelector('.player-page') as HTMLElement;
      expect(player.classList.contains('tablet-stacked')).toBeFalse();
      const queuePanel = host.querySelector('.panel-queue') as HTMLElement;
      const lyricsPanel = host.querySelector('.panel-lyrics') as HTMLElement;
      const vizPanel = host.querySelector('.panel-viz') as HTMLElement;
      const handles = host.querySelectorAll('.resize-handle');
      expect(handles.length).toBe(0);
      expect(queuePanel.classList.contains('hidden')).toBeTrue();
      expect(lyricsPanel.classList.contains('hidden')).toBeFalse();
      expect(vizPanel.classList.contains('hidden')).toBeFalse();
      expect(lyricsPanel.style.flexBasis).toBe('');
      expect(component.listWidth()).toBe(41);
      expect(component.lyricsWidth()).toBe(29);
      expect(prefs.savePanelLayout).not.toHaveBeenCalled();
    });

    it('opens and closes the lateral queue drawer without touching desktop widths', async () => {
      stubView({ compact: true });
      const host = await render();
      component.setMainView('player');
      fixture.detectChanges();
      const queuePanel = host.querySelector('.panel-queue') as HTMLElement;
      const toggle = host.querySelector('.queue-toggle') as HTMLButtonElement;
      const queueStub = fixture.debugElement.query(
        (de) => de.componentInstance instanceof StubQueuePanelComponent,
      ).componentInstance as StubQueuePanelComponent;

      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(queueStub.dismissible).toBeTrue();
      expect(queuePanel.classList.contains('hidden')).toBeTrue();

      toggle.click();
      fixture.detectChanges();
      expect(component.tabletQueueOpen()).toBeTrue();
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      expect(queuePanel.classList.contains('hidden')).toBeFalse();
      expect(prefs.savePanelLayout).not.toHaveBeenCalled();

      queueStub.dismiss.emit();
      fixture.detectChanges();
      expect(component.tabletQueueOpen()).toBeFalse();
      expect(queuePanel.classList.contains('hidden')).toBeTrue();

      component.setMainView('library');
      expect(component.tabletQueueOpen()).toBeFalse();
    });

    it('stacks cover above lyrics when narrow portrait tablet columns do not fit', async () => {
      stubView({ compact: true, narrow: true });
      const host = await render();
      component.setMainView('player');
      fixture.detectChanges();
      const player = host.querySelector('.player-page') as HTMLElement;
      expect(component.isTabletNarrow()).toBeTrue();
      expect(player.classList.contains('tablet-stacked')).toBeTrue();
    });

    it('reacts to hot media-query changes between phone, tablet and desktop', async () => {
      const listeners = new Map<string, Set<(e: MediaQueryListEvent) => void>>();
      spyOn(window, 'matchMedia').and.callFake((query: string) => {
        const set = new Set<(e: MediaQueryListEvent) => void>();
        listeners.set(query, set);
        return {
          matches: false,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) => set.add(cb),
          removeEventListener: (_: string, cb: (e: MediaQueryListEvent) => void) =>
            set.delete(cb),
          dispatchEvent: () => false,
        } as unknown as MediaQueryList;
      });
      const host = await render();
      component.setMainView('player');
      fixture.detectChanges();
      expect(component.isMobile()).toBeFalse();
      expect(component.isTablet()).toBeFalse();

      const fire = (queryPart: string, matches: boolean): void => {
        for (const [query, callbacks] of listeners) {
          if (query.includes(queryPart)) {
            callbacks.forEach((cb) => cb({ matches } as MediaQueryListEvent));
          }
        }
      };
      fire('max-width: 1023px', true);
      fixture.detectChanges();
      expect(component.isTablet()).toBeTrue();
      expect(host.querySelector('.panel-queue')?.classList.contains('hidden')).toBeTrue();

      fire('max-width: 767px', true);
      fixture.detectChanges();
      expect(component.isMobile()).toBeTrue();
      expect(component.isTablet()).toBeFalse();

      fire('max-width: 767px', false);
      fire('max-width: 1023px', false);
      fixture.detectChanges();
      expect(component.isMobile()).toBeFalse();
      expect(component.isTablet()).toBeFalse();
      expect(host.querySelector('.panel-lyrics')?.classList.contains('hidden')).toBeFalse();
    });
  });

  describe('mobile playback bar (U03)', () => {
    const stubViewport = (mobile: boolean, compact: boolean): void => {
      spyOn(window, 'matchMedia').and.callFake((query: string) => ({
        matches: query.includes('767')
          ? mobile
          : query.includes('1023')
            ? compact
            : false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList);
    };

    const render = async (): Promise<HTMLElement> => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    it('puts the playback controls at the bottom on mobile and moves volume into More', async () => {
      stubViewport(true, true);
      const host = await render();

      expect(component.isMobile()).toBeTrue();
      expect(component.isCompact()).toBeTrue();
      const bar = host.querySelector('.controls-bar') as HTMLElement;
      expect(bar.querySelector('.np-wrap')).not.toBeNull();
      expect(bar.querySelector('.transport')).not.toBeNull();
      expect(bar.querySelector('.mode-row')).not.toBeNull();
      expect(bar.querySelector('.progress-row')).not.toBeNull();
      expect(bar.querySelector('.vol-wrap')).toBeNull();
      expect(host.querySelector('.more-btn')).not.toBeNull();

      (host.querySelector('.more-btn') as HTMLButtonElement).click();
      fixture.detectChanges();
      const volume = host.querySelector('#more-volume') as HTMLInputElement;
      expect(volume).not.toBeNull();
      expect(volume.getAttribute('aria-label')).toBe('controls.volume');
      volume.value = '0.25';
      volume.dispatchEvent(new Event('input'));
      expect(player.setVolume).toHaveBeenCalledWith(0.25);
      expect(prefs.saveVolume).toHaveBeenCalledWith(0.25);
    });

    it('keeps the desktop controls bar with inline volume and no More button', async () => {
      stubViewport(false, false);
      const host = await render();

      expect(component.isMobile()).toBeFalse();
      expect(component.isCompact()).toBeFalse();
      expect(host.querySelector('.vol-wrap')).not.toBeNull();
      expect(host.querySelector('.controls-bar .vol-slider')?.getAttribute('aria-label')).toBe(
        'controls.volume',
      );
      expect(host.querySelector('.more-btn')).toBeNull();
    });

    it('keeps mobile transport and mode actions unchanged', async () => {
      stubViewport(true, true);
      const host = await render();
      const buttons = Array.from(
        host.querySelectorAll('.controls-bar .ctrl-btn'),
      ) as HTMLButtonElement[];
      buttons[0].click();
      buttons[1].click();
      buttons[2].click();
      const mode = host.querySelector('.controls-bar .mode-btn') as HTMLButtonElement;
      mode.click();

      expect(orchestrator.prev).toHaveBeenCalled();
      expect(player.togglePlay).toHaveBeenCalled();
      expect(orchestrator.next).toHaveBeenCalled();
      expect(orchestrator.setPlayMode).toHaveBeenCalled();
    });

    it('hides inline volume when the browser cannot adjust it (iOS)', async () => {
      stubViewport(false, false);
      const host = await render();
      expect(host.querySelector('.vol-wrap')).not.toBeNull();

      (component as any).volumeAdjustable.set(false);
      fixture.detectChanges();
      expect(host.querySelector('.vol-wrap')).toBeNull();
    });

    it('does not put a dead volume slider in More when volume is unsupported', async () => {
      stubViewport(true, true);
      const host = await render();
      (component as any).volumeAdjustable.set(false);
      fixture.detectChanges();
      (host.querySelector('.more-btn') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(host.querySelector('#more-volume')).toBeNull();
    });

    it('keeps the update banner rendered while mobile controls are visible', async () => {
      stubViewport(true, true);
      await render();
      pwa.updateAvailable$.next(true);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('.controls-bar')).not.toBeNull();
      expect(host.querySelector('.update-banner')).not.toBeNull();
    });
  });
  describe('readability and accessibility (U09)', () => {
    it('shows three themes without custom and marks pressed state with a non-color check', () => {
      document.documentElement.setAttribute('data-theme', 'dark');
      fixture.detectChanges();
      component.isCompact.set(false);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const buttons = Array.from(host.querySelectorAll('.theme-opt')) as HTMLButtonElement[];
      expect(buttons.length).toBe(3);
      expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
        'header.themeDark',
        'header.themeLight',
        'header.themeDynamic',
      ]);
      expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
      expect(buttons[0].querySelector('.active-mark')).not.toBeNull();
      expect(buttons[1].querySelector('.active-mark')).toBeNull();

      buttons[1].click();
      fixture.detectChanges();
      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
      expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
      expect(buttons[1].querySelector('.active-mark')).not.toBeNull();
      document.documentElement.removeAttribute('data-theme');
    });

    it('exposes aria-pressed and a check mark on playback mode buttons', () => {
      orchestrator.playMode$.next('loop');
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const buttons = Array.from(host.querySelectorAll('.mode-btn')) as HTMLButtonElement[];
      expect(buttons.length).toBe(3);
      expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
      expect(buttons[1].querySelector('.active-check')).not.toBeNull();
      expect(buttons[0].querySelector('.active-check')).toBeNull();
    });
  });

  describe('shortcuts and mute (U10)', () => {
    const keyEvent = (
      key: string,
      code = '',
      extra: Record<string, unknown> = {},
      target: EventTarget = document.body,
    ): KeyboardEvent =>
      ({
        key,
        code,
        target,
        preventDefault: jasmine.createSpy('preventDefault'),
        ...extra,
      }) as unknown as KeyboardEvent;

    it('mutes, remembers the previous volume and restores it', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      player.setVolume.calls.reset();
      prefs.saveVolume.calls.reset();
      prefs.savePreviousVolume.calls.reset();

      component.toggleMute();
      expect(component.muted()).toBeTrue();
      expect(player.setVolume).toHaveBeenCalledWith(0);
      expect(prefs.saveVolume).toHaveBeenCalledWith(0);
      expect(prefs.savePreviousVolume).toHaveBeenCalledWith(0.5);

      component.toggleMute();
      expect(component.muted()).toBeFalse();
      expect(player.setVolume).toHaveBeenCalledWith(0.5);
      expect(prefs.saveVolume).toHaveBeenCalledWith(0.5);
      expect(prefs.savePreviousVolume).toHaveBeenCalledWith(0.5);
    });

    it('restores from volume 0 using the persisted previous volume or 0.8', async () => {
      fixture.detectChanges();
      await fixture.whenStable();

      prefs.loadVolume.and.returnValue(0);
      prefs.loadPreviousVolume.and.returnValue(null);
      player.setVolume.calls.reset();
      prefs.savePreviousVolume.calls.reset();
      (component as any).restoreVolume();
      expect(component.muted()).toBeTrue();
      expect(player.setVolume).toHaveBeenCalledWith(0);
      expect(prefs.savePreviousVolume).toHaveBeenCalledWith(0.8);
      player.setVolume.calls.reset();
      component.toggleMute();
      expect(player.setVolume).toHaveBeenCalledWith(0.8);

      prefs.loadVolume.and.returnValue(0);
      prefs.loadPreviousVolume.and.returnValue(0.35);
      player.setVolume.calls.reset();
      (component as any).restoreVolume();
      player.setVolume.calls.reset();
      component.toggleMute();
      expect(player.setVolume).toHaveBeenCalledWith(0.35);
    });

    it('handles the volume slider through zero and remembers the last non-zero value', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      prefs.savePreviousVolume.calls.reset();

      component.setVolume({ target: { value: '0.3' } } as unknown as Event);
      expect(component.muted()).toBeFalse();
      expect(prefs.savePreviousVolume).toHaveBeenCalledWith(0.3);

      component.setVolume({ target: { value: '0' } } as unknown as Event);
      expect(component.muted()).toBeTrue();
      expect(prefs.saveVolume).toHaveBeenCalledWith(0);
      expect(prefs.savePreviousVolume).toHaveBeenCalledWith(0.3);

      player.setVolume.calls.reset();
      component.toggleMute();
      expect(player.setVolume).toHaveBeenCalledWith(0.3);

      player.setVolume.calls.reset();
      component.setVolume({ target: { value: 'not-a-number' } } as unknown as Event);
      expect(player.setVolume).not.toHaveBeenCalled();
    });

    it('starts muted when the player is already at zero and no volume is saved', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      player.volumeValue = 0;
      prefs.loadVolume.and.returnValue(null);
      prefs.loadPreviousVolume.and.returnValue(null);
      (component as any).restoreVolume();
      expect(component.muted()).toBeTrue();
      player.setVolume.calls.reset();
      component.toggleMute();
      expect(player.setVolume).toHaveBeenCalledWith(0.8);
    });

    it('toggles mute from the desktop and mobile More buttons with accessible state', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      component.isCompact.set(false);
      component.isMobile.set(false);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const desktopBtn = host.querySelector('.vol-wrap .mute-btn') as HTMLButtonElement;
      expect(desktopBtn).not.toBeNull();
      expect(desktopBtn.getAttribute('aria-pressed')).toBe('false');
      expect(desktopBtn.getAttribute('aria-label')).toBe('controls.mute');
      desktopBtn.click();
      fixture.detectChanges();
      expect(component.muted()).toBeTrue();
      expect(desktopBtn.getAttribute('aria-pressed')).toBe('true');
      expect(desktopBtn.getAttribute('aria-label')).toBe('controls.unmute');
      expect(desktopBtn.textContent).toContain('volume_off');

      component.isCompact.set(true);
      component.isMobile.set(true);
      fixture.detectChanges();
      (host.querySelector('.more-btn') as HTMLButtonElement).click();
      fixture.detectChanges();
      const mobileBtn = host.querySelector('.more-volume .mute-btn') as HTMLButtonElement;
      expect(mobileBtn).not.toBeNull();
      mobileBtn.click();
      fixture.detectChanges();
      expect(component.muted()).toBeFalse();
    });

    it('handles M, /, N, P and ? shortcuts', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      component.isCompact.set(false);
      component.setMainView('player');
      fixture.detectChanges();
      const stubSongList = (component as any).songList as StubSongListComponent;
      expect(stubSongList).toBeTruthy();

      component.handleKeyboard(keyEvent('m', 'KeyM'));
      expect(component.muted()).toBeTrue();
      component.handleKeyboard(keyEvent('m', 'KeyM'));
      expect(component.muted()).toBeFalse();

      component.handleKeyboard(keyEvent('n', 'KeyN'));
      expect(orchestrator.next).toHaveBeenCalled();
      component.handleKeyboard(keyEvent('p', 'KeyP'));
      expect(orchestrator.prev).toHaveBeenCalled();

      const slash = keyEvent('/', 'Slash');
      component.handleKeyboard(slash);
      expect(component.mainView()).toBe('library');
      expect(stubSongList.focusCalls).toBe(1);
      expect(slash.preventDefault).toHaveBeenCalled();

      const help = keyEvent('?', 'Slash', { shiftKey: true });
      component.handleKeyboard(help);
      fixture.detectChanges();
      expect(component.shortcutsOpen()).toBeTrue();
      expect(help.preventDefault).toHaveBeenCalled();
      const host = fixture.nativeElement as HTMLElement;
      const dialog = host.querySelector('.shortcuts-dialog[role="dialog"][aria-modal="true"]') as HTMLElement;
      expect(dialog).not.toBeNull();
      expect(dialog.textContent).toContain('shortcuts.title');
      const keys = Array.from(dialog.querySelectorAll('kbd')).map((el) => el.textContent ?? '');
      for (const expected of [
        'Space',
        'MediaPlayPause',
        'M',
        '/',
        'N',
        'MediaTrackNext',
        'P',
        'MediaTrackPrevious',
        '←',
        '→',
        '↑',
        '↓',
        '?',
      ]) {
        expect(keys.join(' ')).toContain(expected);
      }
      expect(dialog.querySelectorAll('.shortcut-row').length).toBe(
        component.shortcutHelp.length,
      );
      expect(dialog.textContent).toContain('shortcuts.playPause');
      expect(dialog.textContent).toContain('shortcuts.volume');

      const dismiss = keyEvent('Escape', 'Escape');
      component.handleKeyboard(dismiss);
      fixture.detectChanges();
      expect(component.shortcutsOpen()).toBeFalse();
      expect(host.querySelector('.shortcuts-dialog')).toBeNull();
    });

    it('opens the shortcut help from the header and More actions', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      component.isCompact.set(false);
      fixture.detectChanges();
      let host = fixture.nativeElement as HTMLElement;
      (host.querySelector('.help-btn') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(component.shortcutsOpen()).toBeTrue();
      (host.querySelector('.shortcuts-dialog .more-close') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(component.shortcutsOpen()).toBeFalse();

      component.isCompact.set(true);
      fixture.detectChanges();
      (host.querySelector('.more-btn') as HTMLButtonElement).click();
      fixture.detectChanges();
      const helpAction = Array.from(
        host.querySelectorAll('.more-actions .more-action'),
      ).find((el) => el.textContent?.includes('shortcuts.title')) as HTMLButtonElement;
      expect(helpAction).toBeTruthy();
      helpAction.click();
      fixture.detectChanges();
      expect(component.moreOpen()).toBeFalse();
      expect(component.shortcutsOpen()).toBeTrue();
    });

    it('ignores shortcuts in text fields', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      const input = document.createElement('input');
      const textarea = document.createElement('textarea');
      const select = document.createElement('select');
      const editable = document.createElement('div');
      editable.contentEditable = 'true';
      for (const target of [input, textarea, select, editable]) {
        component.handleKeyboard(keyEvent('m', 'KeyM', {}, target));
        component.handleKeyboard(keyEvent('n', 'KeyN', {}, target));
        component.handleKeyboard(keyEvent('?', 'Slash', { shiftKey: true }, target));
      }
      expect(component.muted()).toBeFalse();
      expect(orchestrator.next).not.toHaveBeenCalled();
      expect(component.shortcutsOpen()).toBeFalse();
    });

    it('ignores shortcuts with modifiers, allowing Shift only for help', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      component.setMainView('player');
      fixture.detectChanges();
      for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey']) {
        component.handleKeyboard(keyEvent('m', 'KeyM', { [mod]: true }));
        component.handleKeyboard(keyEvent('n', 'KeyN', { [mod]: true }));
        component.handleKeyboard(keyEvent('p', 'KeyP', { [mod]: true }));
        component.handleKeyboard(keyEvent('/', 'Slash', { [mod]: true }));
      }
      expect(component.muted()).toBeFalse();
      expect(orchestrator.next).not.toHaveBeenCalled();
      expect(orchestrator.prev).not.toHaveBeenCalled();
      expect(component.mainView()).toBe('player');
      expect(component.shortcutsOpen()).toBeFalse();

      for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
        component.handleKeyboard(keyEvent('?', 'Slash', { shiftKey: true, [mod]: true }));
      }
      expect(component.shortcutsOpen()).toBeFalse();

      component.handleKeyboard(keyEvent('?', 'Slash', { shiftKey: true }));
      expect(component.shortcutsOpen()).toBeTrue();
    });

    it('ignores shortcuts while any aria-modal dialog is open', async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      component.setMainView('player');
      fixture.detectChanges();
      const modal = document.createElement('div');
      modal.setAttribute('aria-modal', 'true');
      document.body.appendChild(modal);
      try {
        component.handleKeyboard(keyEvent('m', 'KeyM'));
        component.handleKeyboard(keyEvent('n', 'KeyN'));
        component.handleKeyboard(keyEvent('?', '?', { shiftKey: true }));
        expect(component.muted()).toBeFalse();
        expect(orchestrator.next).not.toHaveBeenCalled();
        expect(component.shortcutsOpen()).toBeFalse();
      } finally {
        modal.remove();
      }
      component.handleKeyboard(keyEvent('m', 'KeyM'));
      expect(component.muted()).toBeTrue();
    });
  });

  describe('resume playback (U11)', () => {
    const savedView = {
      mainView: 'player' as const,
      mobilePanel: 'viz' as const,
      rightPanel: 'karaoke' as const,
    };

    function setupFolderWith(songs: any[]): void {
      persistence.loadFolder.and.resolveTo({ id: 'default', catalog: [] });
      catalog.restoreSongs.and.resolveTo(songs);
      metaCache.hydrateSongs.and.resolveTo(songs);
      songRepo.songsValue = songs;
    }

    async function initWithResume(
      songs: any[],
      state: any,
    ): Promise<HTMLElement> {
      setupFolderWith(songs);
      prefs.loadResumeState.and.returnValue(state);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    it('offers to resume the saved song with title and timestamp without autoplay', async () => {
      const song = makeSong({ id: 'resume-1', title: 'Mi Canción' });
      ui.t = (key: string, params?: Record<string, string | number>) =>
        key === 'resume.offer'
          ? `Continue with ${params?.['title']} at ${params?.['time']}`
          : key;
      const host = await initWithResume([song], {
        songId: song.id,
        seconds: 75,
        view: savedView,
      });

      expect(player.resolveFile).toHaveBeenCalledWith(song);
      const notice = host.querySelector('.resume-notice');
      expect(notice).not.toBeNull();
      expect(notice?.textContent).toContain('Continue with Mi Canción at 1:15');
      expect(notice?.querySelector('.resume-continue')?.textContent).toContain('resume.continue');
      expect(notice?.querySelector('.resume-dismiss')?.textContent).toContain('resume.dismiss');
      expect(player.play).not.toHaveBeenCalled();
      expect(player.loadPaused).not.toHaveBeenCalled();
      expect(player.togglePlay).not.toHaveBeenCalled();
    });

    it('continues paused at the saved second and restores the saved view', async () => {
      const song = makeSong({ id: 'resume-1', title: 'Mi Canción' });
      const songs = [song];
      const host = await initWithResume(songs, {
        songId: song.id,
        seconds: 75,
        view: savedView,
      });

      const continueBtn = host.querySelector('.resume-continue') as HTMLButtonElement;
      expect(continueBtn).not.toBeNull();
      continueBtn.click();
      fixture.detectChanges();

      expect(player.loadPaused).toHaveBeenCalledWith(song, songs, 75);
      expect(player.play).not.toHaveBeenCalled();
      expect(player.togglePlay).not.toHaveBeenCalled();
      expect(component.mainView()).toBe('player');
      expect(component.mobilePanel()).toBe('viz');
      expect(component.rightPanel()).toBe('karaoke');
      expect(component.resumeOffer()).toBeNull();
      expect(host.querySelector('.resume-notice')).toBeNull();

      component.continueResume();
      expect(player.loadPaused).toHaveBeenCalledTimes(1);
    });

    it('restores library view and closes the tablet queue when continuing', async () => {
      const song = makeSong({ id: 'resume-1' });
      const host = await initWithResume([song], {
        songId: song.id,
        seconds: 12,
        view: {
          mainView: 'library',
          mobilePanel: 'list',
          rightPanel: 'viz',
        },
      });
      component.tabletQueueOpen.set(true);
      (host.querySelector('.resume-continue') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(component.mainView()).toBe('library');
      expect(component.mobilePanel()).toBe('list');
      expect(component.rightPanel()).toBe('viz');
      expect(component.tabletQueueOpen()).toBeFalse();
      expect(player.loadPaused).toHaveBeenCalledWith(song, [song], 12);
    });

    it('dismisses the offer and clears the saved state', async () => {
      const song = makeSong({ id: 'resume-1' });
      const host = await initWithResume([song], {
        songId: song.id,
        seconds: 30,
        view: savedView,
      });
      const dismissBtn = host.querySelector('.resume-dismiss') as HTMLButtonElement;
      expect(dismissBtn).not.toBeNull();
      dismissBtn.click();
      fixture.detectChanges();

      expect(component.resumeOffer()).toBeNull();
      expect(prefs.clearResumeState).toHaveBeenCalled();
      expect(host.querySelector('.resume-notice')).toBeNull();
    });

    it('does not offer when the song or its file is no longer available', async () => {
      const song = makeSong({ id: 'resume-1' });
      const host = await initWithResume([], {
        songId: song.id,
        seconds: 30,
        view: savedView,
      });
      expect(component.resumeOffer()).toBeNull();
      expect(host.querySelector('.resume-notice')).toBeNull();
      expect(player.resolveFile).not.toHaveBeenCalled();

      player.resolveFile.calls.reset();
      player.resolveFile.and.resolveTo(null);
      fixture.destroy();
      fixture = TestBed.createComponent(AppComponent);
      component = fixture.componentInstance;
      const second = await initWithResume([song], {
        songId: song.id,
        seconds: 30,
        view: savedView,
      });
      expect(player.resolveFile).toHaveBeenCalledWith(song);
      expect(component.resumeOffer()).toBeNull();
      expect(second.querySelector('.resume-notice')).toBeNull();
    });

    it('saves the current song, second and view at most every five seconds', async () => {
      let now = 1_000_000;
      spyOn(Date, 'now').and.callFake(() => now);
      const song = makeSong({ id: 'resume-1' });
      setupFolderWith([song]);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      prefs.saveResumeState.calls.reset();

      (player.currentTime$ as BehaviorSubject<number>).next(5);
      expect(prefs.saveResumeState).not.toHaveBeenCalled();

      component.setMainView('player');
      component.setMobilePanel('viz');
      component.setRightPanel('karaoke');
      currentSong$.next(song);
      player.currentTimeValue = 12;
      (player.currentTime$ as BehaviorSubject<number>).next(12);
      expect(prefs.saveResumeState).toHaveBeenCalledTimes(1);
      expect(prefs.saveResumeState.calls.mostRecent().args[0]).toEqual({
        songId: song.id,
        seconds: 12,
        view: savedView,
      });

      now += 1000;
      player.currentTimeValue = 13;
      (player.currentTime$ as BehaviorSubject<number>).next(13);
      expect(prefs.saveResumeState).toHaveBeenCalledTimes(1);

      now += 4000;
      player.currentTimeValue = 14;
      (player.currentTime$ as BehaviorSubject<number>).next(14);
      expect(prefs.saveResumeState).toHaveBeenCalledTimes(2);
      expect(prefs.saveResumeState.calls.mostRecent().args[0].seconds).toBe(14);

      now += 500;
      component.setMobilePanel('list');
      expect(prefs.saveResumeState).toHaveBeenCalledTimes(2);

      let visibility: DocumentVisibilityState = 'visible';
      spyOnProperty(document, 'visibilityState', 'get').and.callFake(() => visibility);
      document.dispatchEvent(new Event('visibilitychange'));
      expect(prefs.saveResumeState).toHaveBeenCalledTimes(2);

      player.currentTimeValue = 15;
      visibility = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
      expect(prefs.saveResumeState).toHaveBeenCalledTimes(3);
      expect(prefs.saveResumeState.calls.mostRecent().args[0]).toEqual({
        songId: song.id,
        seconds: 15,
        view: {
          mainView: 'player',
          mobilePanel: 'list',
          rightPanel: 'karaoke',
        },
      });
    });

    it('removes the visibility listener when destroyed', async () => {
      setupFolderWith([makeSong({ id: 'resume-1' })]);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      prefs.saveResumeState.calls.reset();
      spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');
      component.ngOnDestroy();
      document.dispatchEvent(new Event('visibilitychange'));
      expect(prefs.saveResumeState).not.toHaveBeenCalled();
    });
  });

  describe('keep awake (U12)', () => {
    const syncedSong = () =>
      makeSong({
        id: 'wake-1',
        lrcTimings: [{ time: 0, text: 'Hola' }],
      });

    async function initWithKeepAwake(enabled: boolean): Promise<HTMLElement> {
      prefs.loadKeepAwake.and.returnValue(enabled);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }

    function setPlaying(playing: boolean): void {
      player.isPlayingValue = playing;
      (player.isPlaying$ as BehaviorSubject<boolean>).next(playing);
    }

    function activate(song: any = syncedSong()): void {
      player.currentSong$.next(song);
      component.setMainView('player');
      setPlaying(true);
    }

    it('shows a default-off switch in More and persists its state', async () => {
      const host = await initWithKeepAwake(false);
      expect(component.keepAwakeEnabled()).toBeFalse();
      component.isCompact.set(true);
      fixture.detectChanges();
      (host.querySelector('.more-btn') as HTMLButtonElement).click();
      fixture.detectChanges();

      const toggle = host.querySelector('.wake-lock-toggle') as HTMLButtonElement;
      expect(toggle).not.toBeNull();
      expect(toggle.getAttribute('role')).toBe('switch');
      expect(toggle.getAttribute('aria-checked')).toBe('false');
      expect(toggle.textContent).toContain('wakeLock.keepOn');

      toggle.click();
      fixture.detectChanges();
      expect(component.keepAwakeEnabled()).toBeTrue();
      expect(prefs.saveKeepAwake).toHaveBeenCalledWith(true);
      expect(toggle.getAttribute('aria-checked')).toBe('true');

      toggle.click();
      fixture.detectChanges();
      expect(component.keepAwakeEnabled()).toBeFalse();
      expect(prefs.saveKeepAwake).toHaveBeenCalledWith(false);
      expect(toggle.getAttribute('aria-checked')).toBe('false');
    });

    it('restores the persisted switch state', async () => {
      await initWithKeepAwake(true);
      expect(component.keepAwakeEnabled()).toBeTrue();
    });

    it('acquires only when enabled, playing, with synced lyrics and player visible', async () => {
      await initWithKeepAwake(true);
      expect(wakeLock.request).not.toHaveBeenCalled();

      const plain = makeSong({ id: 'plain', lrcTimings: [] });
      const synced = syncedSong();
      component.setMainView('player');
      player.currentSong$.next(plain);
      setPlaying(true);
      expect(wakeLock.request).not.toHaveBeenCalled();

      setPlaying(false);
      player.currentSong$.next(synced);
      expect(wakeLock.request).not.toHaveBeenCalled();

      setPlaying(true);
      expect(wakeLock.request).toHaveBeenCalledTimes(1);

      component.setMainView('library');
      expect(wakeLock.release).toHaveBeenCalledTimes(1);
      component.setMainView('player');
      expect(wakeLock.request).toHaveBeenCalledTimes(2);
    });

    it('does not acquire when the switch is off', async () => {
      await initWithKeepAwake(false);
      activate();
      expect(wakeLock.request).not.toHaveBeenCalled();
      expect(wakeLock.release).not.toHaveBeenCalled();
    });

    it('stays active across mobile sub-tabs and releases on pause', async () => {
      await initWithKeepAwake(true);
      activate();
      expect(wakeLock.request).toHaveBeenCalledTimes(1);

      component.setMobilePanel('list');
      component.setMobilePanel('viz');
      component.setMobilePanel('lyrics');
      expect(wakeLock.release).not.toHaveBeenCalled();
      expect(wakeLock.request).toHaveBeenCalledTimes(1);

      setPlaying(false);
      expect(wakeLock.release).toHaveBeenCalledTimes(1);
      setPlaying(true);
      expect(wakeLock.request).toHaveBeenCalledTimes(2);
    });

    it('releases when switched off and reacquires when switched back on', async () => {
      await initWithKeepAwake(true);
      activate();
      expect(wakeLock.request).toHaveBeenCalledTimes(1);

      component.toggleKeepAwake();
      expect(prefs.saveKeepAwake).toHaveBeenCalledWith(false);
      expect(wakeLock.release).toHaveBeenCalledTimes(1);

      component.toggleKeepAwake();
      expect(prefs.saveKeepAwake).toHaveBeenCalledWith(true);
      expect(wakeLock.request).toHaveBeenCalledTimes(2);
    });

    it('acquires when synced lyrics arrive during playback', async () => {
      await initWithKeepAwake(true);
      const song = makeSong({ id: 'late', lrcTimings: [] });
      player.currentSong$.next(song);
      component.setMainView('player');
      setPlaying(true);
      expect(wakeLock.request).not.toHaveBeenCalled();

      song.lrcTimings = [{ time: 0, text: 'Ahora sí' }];
      (player.currentTime$ as BehaviorSubject<number>).next(11);
      expect(wakeLock.request).toHaveBeenCalledTimes(1);
    });

    it('releases when the tab hides, reacquires when it returns and releases on destroy', async () => {
      let visibility: DocumentVisibilityState = 'visible';
      spyOnProperty(document, 'visibilityState', 'get').and.callFake(
        () => visibility,
      );
      await initWithKeepAwake(true);
      activate();
      expect(wakeLock.request).toHaveBeenCalledTimes(1);

      visibility = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
      expect(wakeLock.release).toHaveBeenCalledTimes(1);

      visibility = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      expect(wakeLock.request).toHaveBeenCalledTimes(2);

      fixture.destroy();
      expect(wakeLock.release).toHaveBeenCalledTimes(2);

      visibility = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
      visibility = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      expect(wakeLock.request).toHaveBeenCalledTimes(2);
    });
  });

});

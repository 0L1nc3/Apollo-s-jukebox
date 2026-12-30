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
} from './interfaces/tokens';
import { CatalogService } from './services/catalog.service';
import { MetadataCacheService } from './services/metadata-cache.service';
import { makeSong } from './testing/test-helpers';

@Component({ selector: 'app-file-loader', standalone: true, template: '' })
class StubFileLoaderComponent {}

@Component({ selector: 'app-theme-customizer', standalone: true, template: '' })
class StubThemeCustomizerComponent {
  @Input() activeTheme: unknown = null;
}

@Component({ selector: 'app-lyrics-batch-embed', standalone: true, template: '' })
class StubLyricsBatchEmbedComponent {}

@Component({ selector: 'app-song-list', standalone: true, template: '' })
class StubSongListComponent {
  @Output() collapse = new EventEmitter<void>();
}

@Component({ selector: 'app-queue-panel', standalone: true, template: '' })
class StubQueuePanelComponent {}

@Component({ selector: 'app-lyrics-display', standalone: true, template: '' })
class StubLyricsDisplayComponent {
  @Output() collapse = new EventEmitter<void>();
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
      setVolume: jasmine.createSpy('setVolume'),
      play: jasmine.createSpy('play'),
      togglePlay: jasmine.createSpy('togglePlay'),
      seek: jasmine.createSpy('seek'),
      formatTime: (s: number | null) => `${s ?? 0}s`,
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
      loadPlayMode: jasmine.createSpy('loadPlayMode').and.returnValue('loop'),
      savePlayMode: jasmine.createSpy('savePlayMode'),
      loadPanelLayout: jasmine.createSpy('loadPanelLayout').and.returnValue({ list: 40, lyrics: 30 }),
      savePanelLayout: jasmine.createSpy('savePanelLayout'),
      saveLanguage: jasmine.createSpy('saveLanguage'),
      loadCustomTheme: jasmine.createSpy('loadCustomTheme').and.returnValue(null),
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

  it('setTheme saves and applies per theme', () => {
    component.setTheme('dark');
    expect(prefs.saveTheme).toHaveBeenCalledWith('dark');
    expect(customTheme.clear).toHaveBeenCalled();
    expect(bg.apply).toHaveBeenCalled();

    component.setTheme('custom');
    expect(customTheme.apply).toHaveBeenCalled();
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

  it('formatTime and progress work', () => {
    expect(component.formatTime(12)).toBe('12s');
    expect(component.progress()).toBe(10);
  });

  it('onSongChanged handles non-dynamic theme without error', () => {
    component.setTheme('dark');
    (component as any).onSongChanged(makeSong());
    expect(bg.apply).toHaveBeenCalled();
  });

  it('seek computes position and delegates', () => {
    const bar = { getBoundingClientRect: () => ({ left: 0, width: 100 }) } as any;
    component.seek({ currentTarget: bar, clientX: 25 } as any);
    expect(player.seek).toHaveBeenCalledWith(25);
  });

  it('isDarkTheme and resolveTheme', () => {
    component.setTheme('dark');
    expect(component.isDarkTheme()).toBeTrue();
    expect(component.resolveTheme()).toBe('dark');
  });

  it('progress returns 0 when there is no duration', () => {
    player.durationValue = 0;
    player.currentTimeValue = 10;
    expect(component.progress()).toBe(0);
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
});

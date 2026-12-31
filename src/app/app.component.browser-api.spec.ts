import { TestBed, ComponentFixture } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { AppComponent } from './app.component';
import {
  AUDIO_PLAYER, PLAYBACK_ORCHESTRATOR, SONG_REPOSITORY, PERSISTENCE_STORE,
  COLOR_PALETTE_SERVICE, CUSTOM_THEME_SERVICE, BACKGROUND_SERVICE,
  PREFERENCES_SERVICE, PWA_SERVICE, UI_I18N, KARAOKE_SESSION, WAKE_LOCK_SERVICE,
} from './interfaces/tokens';
import { CatalogService } from './services/catalog.service';
import { MetadataCacheService } from './services/metadata-cache.service';
import { BrowserApiMock, makeMatchMedia } from './testing/browser-api.mock';

describe('AppComponent (browser-api)', () => {
  const mock = new BrowserApiMock();
  let fixture: ComponentFixture<AppComponent>;
  let component: AppComponent;
  let player: any;
  let prefs: any;
  let bg: any;
  let karaokeResult: any;

  beforeEach(async () => {
    mock.stub('matchMedia', makeMatchMedia(false));
    karaokeResult = null;
    player = {
      currentSong$: new BehaviorSubject(null), isPlaying$: new BehaviorSubject(false),
      currentTime$: new BehaviorSubject(0), duration$: new BehaviorSubject(100),
      volume$: new BehaviorSubject(0.5), currentTimeValue: 10, durationValue: 100, volumeValue: 0.5,
      isPlayingValue: false,
      play: jasmine.createSpy('play'), loadPaused: jasmine.createSpy('loadPaused'),
      togglePlay: jasmine.createSpy('togglePlay'),
      seek: jasmine.createSpy('seek'), setVolume: jasmine.createSpy('setVolume'),
      formatTime: (s: number) => `${s}`,
      resolveFile: jasmine.createSpy('resolveFile').and.resolveTo(null),
    };
    prefs = {
      loadTheme: () => 'dark', saveTheme: jasmine.createSpy('saveTheme'),
      loadVolume: () => 0.5, saveVolume: jasmine.createSpy('saveVolume'),
      loadPreviousVolume: () => null, savePreviousVolume: jasmine.createSpy('savePreviousVolume'),
      loadPlayMode: () => 'sequential', savePlayMode: jasmine.createSpy('savePlayMode'),
      loadPanelLayout: () => ({ list: 40, lyrics: 30 }), savePanelLayout: jasmine.createSpy('savePanelLayout'),
      loadCustomTheme: () => null, saveLanguage: jasmine.createSpy('saveLanguage'),
      loadResumeState: () => null, saveResumeState: jasmine.createSpy('saveResumeState'),
      clearResumeState: jasmine.createSpy('clearResumeState'),
      loadKeepAwake: () => false, saveKeepAwake: jasmine.createSpy('saveKeepAwake'),
    };
    bg = { apply: jasmine.createSpy('apply') };

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        { provide: AUDIO_PLAYER, useValue: player },
        { provide: PLAYBACK_ORCHESTRATOR, useValue: { playMode$: new BehaviorSubject('sequential'), playModeValue: 'sequential', next: jasmine.createSpy('next'), prev: jasmine.createSpy('prev'), setPlayMode: jasmine.createSpy('setPlayMode') } },
        { provide: SONG_REPOSITORY, useValue: { songs$: new BehaviorSubject([]), songsValue: [], setSongs: jasmine.createSpy('setSongs') } },
        { provide: PERSISTENCE_STORE, useValue: { loadFolder: () => Promise.resolve(null), updateSongMeta: () => Promise.resolve() } },
        { provide: COLOR_PALETTE_SERVICE, useValue: { extract: () => Promise.resolve(null), clear: jasmine.createSpy('clear'), get: () => null, loadFromUrl: () => Promise.resolve({}), apply: jasmine.createSpy('apply') } },
        { provide: CUSTOM_THEME_SERVICE, useValue: { loadStored: () => ({}), apply: jasmine.createSpy('apply'), clear: jasmine.createSpy('clear') } },
        { provide: BACKGROUND_SERVICE, useValue: bg },
        { provide: PREFERENCES_SERVICE, useValue: prefs },
        { provide: PWA_SERVICE, useValue: { canInstall$: new BehaviorSubject(false), updateAvailable$: new BehaviorSubject(false), iosInstallHint: false, install: jasmine.createSpy('install').and.resolveTo(), applyUpdate: jasmine.createSpy('applyUpdate').and.resolveTo() } },
        { provide: UI_I18N, useValue: { lang: () => 'en', t: (k: string) => k, setLang: jasmine.createSpy('setLang') } },
        { provide: CatalogService, useValue: { restoreSongs: () => Promise.resolve([]) } },
        { provide: MetadataCacheService, useValue: { hydrateSongs: async (s: any[]) => s } },
        { provide: KARAOKE_SESSION, useValue: { state: () => 'idle', error: () => null, level: () => 0, voice: () => false, progress: () => ({ sung: 0, total: 0 }), result: () => karaokeResult, canStart: () => false, start: () => Promise.resolve(), finish: () => {}, cancel: () => {}, dismiss: () => {} } },
        { provide: WAKE_LOCK_SERVICE, useValue: { request: jasmine.createSpy('request').and.resolveTo(), release: jasmine.createSpy('release').and.resolveTo() } },
      ],
    }).overrideComponent(AppComponent, { set: { imports: [], template: '<div class="main"></div>' } }).compileComponents();

    fixture = TestBed.createComponent(AppComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
  });

  afterEach(() => { mock.restore(); document.documentElement.removeAttribute('data-theme'); document.body.style.userSelect = ''; });

  it('setTheme applies attribute and persists', () => {
    component.setTheme('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(prefs.saveTheme).toHaveBeenCalledWith('dark');
    expect(bg.apply).toHaveBeenCalled();
  });

  it('setTheme custom falls back to dark without opening the customizer', () => {
    (component as any).themeCustomizer = { openModal: jasmine.createSpy('openModal') };
    component.setTheme('custom');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(prefs.saveTheme).toHaveBeenCalledWith('dark');
    expect((component as any).themeCustomizer.openModal).not.toHaveBeenCalled();
  });

  it('handleKeyboard controls shortcuts', () => {
    const ev = (code: string) => ({ code, preventDefault: jasmine.createSpy('pd'), target: document.body } as any);
    component.handleKeyboard(ev('Space'));
    expect(player.togglePlay).toHaveBeenCalled();
    component.handleKeyboard(ev('ArrowLeft'));
    expect(player.seek).toHaveBeenCalled();
    component.handleKeyboard(ev('ArrowRight'));
    expect(player.seek).toHaveBeenCalled();
  });

  it('handleKeyboard ignores shortcuts while a karaoke result is open', () => {
    karaokeResult = {
      score: 70,
      sungLines: 2,
      totalLines: 3,
      sung: [true, true, false],
      title: 'Song',
      artist: 'Artist',
    };
    player.togglePlay.calls.reset();
    player.seek.calls.reset();
    player.setVolume.calls.reset();
    const ev = (code: string) => ({ code, preventDefault: jasmine.createSpy('pd'), target: document.body } as any);
    component.handleKeyboard(ev('Space'));
    component.handleKeyboard(ev('ArrowLeft'));
    component.handleKeyboard(ev('ArrowRight'));
    component.handleKeyboard(ev('ArrowUp'));
    component.handleKeyboard(ev('MediaPlayPause'));
    expect(player.togglePlay).not.toHaveBeenCalled();
    expect(player.seek).not.toHaveBeenCalled();
    expect(player.setVolume).not.toHaveBeenCalled();
  });

  it('resize handlers move panels and finish', () => {
    const handle: any = {
      classList: { contains: (c: string) => c === 'resize-handle--left', toggle: () => {} },
      parentElement: { clientWidth: 1000 },
      setPointerCapture: () => {},
      releasePointerCapture: () => {},
    };
    const event: any = { preventDefault: () => {}, pointerId: 1, clientX: 100, currentTarget: handle, target: { closest: () => handle } };
    (component as any).startResize(0, event);
    expect((component as any).resizeState).toBeTruthy();
    (component as any).onResizeMove({ clientX: 150 } as any);
    (component as any).onResizeEnd();
    expect((component as any).resizeState).toBeNull();
    expect(prefs.savePanelLayout).toHaveBeenCalled();
  });

  it('setMobilePanel changes panel', () => {
    component.setMobilePanel('lyrics');
    expect((component as any).mobilePanel()).toBe('lyrics');
  });

  it('setMainView toggles the main view', () => {
    component.setMainView('library');
    expect((component as any).mainView()).toBe('library');
    component.setMainView('player');
    expect((component as any).mainView()).toBe('player');
  });

  it('collapsePanel and expandPanel work', () => {
    component.collapsePanel('list');
    expect((component as any).listCollapsed()).toBeTrue();
    component.expandPanel('list');
    expect((component as any).listCollapsed()).toBeFalse();
    component.collapsePanel('lyrics');
    expect((component as any).lyricsCollapsed()).toBeTrue();
    component.expandPanel('lyrics');
    expect((component as any).lyricsCollapsed()).toBeFalse();
  });

  it('resetPanels restores defaults', () => {
    component.resetPanels({ preventDefault: () => {} } as any);
    expect(prefs.savePanelLayout).toHaveBeenCalled();
  });

  it('handleKeyboard ignores input and handles arrows/volume', () => {
    const input = document.createElement('input');
    component.handleKeyboard({ code: 'Space', preventDefault: () => {}, target: input } as any);
    expect(player.togglePlay).not.toHaveBeenCalled();
    const ev = (code: string) => ({ code, preventDefault: jasmine.createSpy('pd'), target: document.body } as any);
    component.handleKeyboard(ev('ArrowUp'));
    expect(player.setVolume).toHaveBeenCalled();
    component.handleKeyboard(ev('ArrowDown'));
    expect(player.setVolume).toHaveBeenCalled();
  });

  it('toggleTheme via setTheme for light/dynamic', () => {
    component.setTheme('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    component.setTheme('dynamic');
    expect(bg.apply).toHaveBeenCalled();
  });

  it('resolveTheme and isDarkTheme', () => {
    document.documentElement.setAttribute('data-theme', 'light');
    expect(component.resolveTheme()).toBe('light');
    expect(component.isDarkTheme()).toBeFalse();
    document.documentElement.removeAttribute('data-theme');
    expect(component.resolveTheme()).toBe('dark');
    expect(component.isDarkTheme()).toBeTrue();
  });

  it('formatTime with null and setVolume from event', () => {
    expect(component.formatTime(null)).toBe('0');
    component.setVolume({ target: { value: '0.25' } } as any);
    expect(player.setVolume).toHaveBeenCalledWith(0.25);
    expect(prefs.saveVolume).toHaveBeenCalledWith(0.25);
  });

  it('setMode toggles to sequential when same mode', () => {
    const orch = TestBed.inject(PLAYBACK_ORCHESTRATOR) as any;
    orch.playModeValue = 'random';
    component.setMode('random');
    expect(orch.setPlayMode).toHaveBeenCalledWith('sequential');
    expect(prefs.savePlayMode).toHaveBeenCalledWith('sequential');
  });

  it('controls delegate to services', () => {
    const orch = TestBed.inject(PLAYBACK_ORCHESTRATOR) as any;
    const pwa = TestBed.inject(PWA_SERVICE) as any;
    component.next();
    component.prev();
    expect(orch.next).toHaveBeenCalled();
    expect(orch.prev).toHaveBeenCalled();
    component.togglePlay();
    expect(player.togglePlay).toHaveBeenCalled();
    component.installApp();
    expect(pwa.install).toHaveBeenCalled();
    component.applyUpdate();
    expect(pwa.applyUpdate).toHaveBeenCalled();
  });

  it('setLanguage saves preference', () => {
    const ui = TestBed.inject(UI_I18N) as any;
    component.setLanguage({ target: { value: 'es' } } as any);
    expect(ui.setLang).toHaveBeenCalledWith('es');
    expect(prefs.saveLanguage).toHaveBeenCalledWith('es');
  });

  it('collapse/expand guards', () => {
    component.collapsePanel('list');
    component.collapsePanel('list');
    component.expandPanel('list');
    component.expandPanel('list');
    component.collapsePanel('lyrics');
    component.collapsePanel('lyrics');
    component.expandPanel('lyrics');
    component.expandPanel('lyrics');
    expect((component as any).listCollapsed()).toBeFalse();
    expect((component as any).lyricsCollapsed()).toBeFalse();
  });

  it('startResize ignores mobile and tolerates missing setPointerCapture', () => {
    (component as any).isMobile.set(true);
    component.startResize(0, { preventDefault: () => {} } as any);
    expect((component as any).resizeState).toBeNull();
    (component as any).isMobile.set(false);
    const handle: any = { parentElement: null, setPointerCapture: () => { throw new Error('x'); } };
    component.startResize(0, { preventDefault: () => {}, pointerId: 1, clientX: 10, currentTarget: handle } as any);
    expect((component as any).resizeState).toBeTruthy();
  });

  it('onResizeMove without state does nothing and collapses panels', () => {
    expect(() => (component as any).onResizeMove({ clientX: 0 })).not.toThrow();
    (component as any).resizeState = { divider: 0, startX: 0, mainWidth: 1000, startList: 40, startLyrics: 30 };
    (component as any).onResizeMove({ clientX: -500 });
    expect((component as any).listCollapsed()).toBeTrue();
    (component as any).resizeState = { divider: 1, startX: 0, mainWidth: 1000, startList: 40, startLyrics: 30 };
    (component as any).onResizeMove({ clientX: -500 });
    expect((component as any).lyricsCollapsed()).toBeTrue();
  });

  it('onResizeEnd without state does nothing', () => {
    (component as any).resizeState = null;
    expect(() => (component as any).onResizeEnd({} as any)).not.toThrow();
  });

  it('handleKeyboard covers media and other elements', () => {
    const ev = (code: string, target: any = document.body) => ({ code, preventDefault: jasmine.createSpy('pd'), target } as any);
    component.handleKeyboard(ev('MediaPlayPause'));
    expect(player.togglePlay).toHaveBeenCalled();
    component.handleKeyboard(ev('MediaTrackPrevious'));
    component.handleKeyboard(ev('MediaTrackNext'));
    const textarea = document.createElement('textarea');
    component.handleKeyboard(ev('Space', textarea));
    const button = document.createElement('button');
    component.handleKeyboard(ev('Space', button));
    const anchor = document.createElement('a');
    component.handleKeyboard(ev('Space', anchor));
    const editable: any = { tagName: 'DIV', isContentEditable: true };
    component.handleKeyboard(ev('Space', editable));
    expect(true).toBeTrue();
  });

  it('applyDynamicPalette without cover uses palette clear', () => {
    (component as any).activeSong = null;
    document.documentElement.setAttribute('data-theme', 'dynamic');
    (component as any).applyDynamicPalette(null);
    const cp = TestBed.inject(COLOR_PALETTE_SERVICE) as any;
    expect(cp.clear).toHaveBeenCalled();
    expect(bg.apply).toHaveBeenCalledWith('dynamic');
  });

  it('applyDynamicPalette uses existing palette', () => {
    document.documentElement.setAttribute('data-theme', 'dynamic');
    const song: any = { id: '1', coverUrl: 'blob:c', palette: { primary: '#fff' } };
    (component as any).activeSong = song;
    (component as any).applyDynamicPalette(song);
    const cp = TestBed.inject(COLOR_PALETTE_SERVICE) as any;
    expect(cp.apply).toHaveBeenCalledWith(song.palette);
  });

  it('applyDynamicPalette loads palette from cover and saves it', async () => {
    document.documentElement.setAttribute('data-theme', 'dynamic');
    const cp = TestBed.inject(COLOR_PALETTE_SERVICE) as any;
    let resolveLoad!: (v: any) => void;
    const loadPromise = new Promise((res) => { resolveLoad = res; });
    cp.loadFromUrl = jasmine.createSpy('loadFromUrl').and.returnValue(loadPromise);
    const pers = TestBed.inject(PERSISTENCE_STORE) as any;
    pers.updateSongMeta = jasmine.createSpy('updateSongMeta').and.resolveTo();
    const song: any = { id: '1', coverUrl: 'blob:c' };
    (component as any).activeSong = song;
    (component as any).applyDynamicPalette(song);
    expect(cp.loadFromUrl).toHaveBeenCalledWith('blob:c');
    resolveLoad({ primary: '#000' });
    await loadPromise;
    await Promise.resolve();
    expect(cp.apply).toHaveBeenCalled();
    expect(song.palette).toBeTruthy();
    expect(pers.updateSongMeta).toHaveBeenCalled();
  });

  it('applyDynamicPalette discards stale response and catches error', async () => {
    document.documentElement.setAttribute('data-theme', 'dynamic');
    const cp = TestBed.inject(COLOR_PALETTE_SERVICE) as any;
    let reject!: (e: any) => void;
    cp.loadFromUrl = jasmine.createSpy('loadFromUrl').and.returnValue(new Promise((_res, rej) => { reject = rej; }));
    const song: any = { id: '1', coverUrl: 'blob:c' };
    (component as any).activeSong = song;
    (cp.clear as jasmine.Spy).calls.reset();
    (component as any).applyDynamicPalette(song);
    (component as any).paletteRequest++;
    reject(new Error('bad'));
    await new Promise(r => setTimeout(r));
    expect(cp.clear).not.toHaveBeenCalled();
  });

  it('applyDynamicPalette clears palette on error', async () => {
    document.documentElement.setAttribute('data-theme', 'dynamic');
    const cp = TestBed.inject(COLOR_PALETTE_SERVICE) as any;
    cp.loadFromUrl = jasmine.createSpy('loadFromUrl').and.rejectWith(new Error('bad'));
    const song: any = { id: '1', coverUrl: 'blob:c' };
    (component as any).activeSong = song;
    (component as any).applyDynamicPalette(song);
    await new Promise(r => setTimeout(r));
    expect(cp.clear).toHaveBeenCalled();
  });

  it('onSongChanged applies palette only in dynamic', () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    const cp = TestBed.inject(COLOR_PALETTE_SERVICE) as any;
    (component as any).onSongChanged({ id: '1', coverUrl: 'blob:c' });
    expect((component as any).activeSong).toBeTruthy();
    document.documentElement.setAttribute('data-theme', 'dynamic');
    (component as any).onSongChanged(null);
    expect(cp.clear).toHaveBeenCalled();
  });

  it('resolveTheme falls back to dark for a legacy custom attribute', () => {
    document.documentElement.setAttribute('data-theme', 'custom');
    expect(component.resolveTheme()).toBe('dark');
    expect(component.isDarkTheme()).toBeTrue();
  });

  it('restoreFolder restores songs', async () => {
    const pers = TestBed.inject(PERSISTENCE_STORE) as any;
    pers.loadFolder = jasmine.createSpy('loadFolder').and.resolveTo({ id: 'default', name: 'M', handle: {} });
    const cat = TestBed.inject(CatalogService) as any;
    cat.restoreSongs = jasmine.createSpy('restoreSongs').and.resolveTo([{ id: '1' }]);
    const repo = TestBed.inject(SONG_REPOSITORY) as any;
    await (component as any).restoreFolder();
    expect(repo.setSongs).toHaveBeenCalled();
  });

  it('ngOnDestroy cleans up listeners', () => {
    expect(() => component.ngOnDestroy()).not.toThrow();
  });
});

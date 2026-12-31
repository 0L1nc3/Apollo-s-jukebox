import { PreferencesService } from './preferences.service';
import { DEFAULT_CUSTOM_THEME } from '../models/custom-theme.model';

describe('PreferencesService', () => {
  let service: PreferencesService;

  beforeEach(() => {
    localStorage.clear();
    service = new PreferencesService();
  });

  it('persists and restores the visualization mode', () => {
    expect(service.loadVizMode()).toBeNull();
    service.saveVizMode('radial');
    expect(service.loadVizMode()).toBe('radial');
  });

  it('rejects invalid visualization modes', () => {
    service.saveVizMode('fake' as any);
    expect(service.loadVizMode()).toBeNull();
  });

  it('rejects stored corrupted values', () => {
    localStorage.setItem('apollo.vizMode', 'no-existe');
    expect(service.loadVizMode()).toBeNull();
  });

  it('rejects a stored numeric value', () => {
    localStorage.setItem('apollo.vizMode', '42');
    expect(service.loadVizMode()).toBeNull();
  });

  it('persists and restores the visualizer enabled state', () => {
    expect(service.loadVizEnabled()).toBeNull();
    service.saveVizEnabled(false);
    expect(service.loadVizEnabled()).toBeFalse();
    service.saveVizEnabled(true);
    expect(service.loadVizEnabled()).toBeTrue();
  });

  it('rejects a corrupted visualizer state value', () => {
    localStorage.setItem('apollo.vizEnabled', 'quizás');
    expect(service.loadVizEnabled()).toBeNull();
  });

  it('persists and restores the panel layout', () => {
    expect(service.loadPanelLayout()).toBeNull();
    service.savePanelLayout({ list: 40, lyrics: 30 });
    expect(service.loadPanelLayout()).toEqual({ list: 40, lyrics: 30 });
  });

  it('rejects an invalid panel layout', () => {
    localStorage.setItem('apollo.panelLayout', '{"list":80,"lyrics":40}');
    expect(service.loadPanelLayout()).toBeNull();
  });

  it('rejects corrupted panel layout JSON', () => {
    localStorage.setItem('apollo.panelLayout', '{no-es-json');
    expect(service.loadPanelLayout()).toBeNull();
  });

  it('persists and restores the cover height', () => {
    expect(service.loadCoverPercent()).toBeNull();
    service.saveCoverPercent(40);
    expect(service.loadCoverPercent()).toBe(40);
  });

  it('rejects out-of-range cover heights', () => {
    localStorage.setItem('apollo.coverPercent', '10');
    expect(service.loadCoverPercent()).toBeNull();
    localStorage.setItem('apollo.coverPercent', '80');
    expect(service.loadCoverPercent()).toBeNull();
    localStorage.setItem('apollo.coverPercent', 'todo');
    expect(service.loadCoverPercent()).toBeNull();
  });

  it('clamps cover height on save', () => {
    service.saveCoverPercent(5);
    expect(service.loadCoverPercent()).toBe(25);
    service.saveCoverPercent(100);
    expect(service.loadCoverPercent()).toBe(75);
  });

  it('persists and restores the custom theme', () => {
    expect(service.loadCustomTheme()).toBeNull();
    const theme = {
      ...DEFAULT_CUSTOM_THEME,
      primary: '#123456',
      accent: '#654321',
    };
    service.saveCustomTheme(theme);
    expect(service.loadCustomTheme()).toEqual(theme);
  });

  it('rejects corrupted custom theme JSON', () => {
    localStorage.setItem('apollo.customTheme', '{no-es-json');
    expect(service.loadCustomTheme()).toBeNull();
  });

  it('rejects a custom theme without valid colors', () => {
    localStorage.setItem(
      'apollo.customTheme',
      JSON.stringify({
        primary: 'rojo',
        accent: '#654321',
        background: '#000000',
        surface: '#111111',
        text: '#ffffff',
        gradientKind: 'solid',
      }),
    );
    expect(service.loadCustomTheme()).toBeNull();
  });

  it('persists and restores the visible list columns', () => {
    expect(service.loadSortColumns()).toEqual(['title', 'artist', 'album']);
    service.saveSortColumns(['title', 'year', 'lastModified']);
    expect(service.loadSortColumns()).toEqual(['title', 'year', 'lastModified']);
  });

  it('discards invalid columns on save', () => {
    service.saveSortColumns(['title', 'bogus' as any]);
    expect(service.loadSortColumns()).toEqual(['title']);
  });

  it('falls back to default with corrupted columns', () => {
    localStorage.setItem('apollo.sort.columns', '{no-es-json');
    expect(service.loadSortColumns()).toEqual(['title', 'artist', 'album']);
    localStorage.setItem('apollo.sort.columns', '42');
    expect(service.loadSortColumns()).toEqual(['title', 'artist', 'album']);
  });

  it('sanitizes invalid gradient values to default', () => {
    localStorage.setItem(
      'apollo.customTheme',
      JSON.stringify({
        primary: '#123456',
        accent: '#654321',
        background: '#000000',
        surface: '#111111',
        text: '#ffffff',
        gradientKind: 'nope',
      }),
    );
    const theme = service.loadCustomTheme();
    expect(theme).not.toBeNull();
    expect(theme?.gradientKind).toBe('solid');
  });

  it('persists and restores the background configuration', () => {
    const config = {
      enabled: true,
      image: 'data:image/jpeg;base64,AAAA',
      opacity: 0.4,
    };
    service.saveBackgroundConfig(config);
    expect(service.loadBackgroundConfig()).toEqual(config);
  });

  it('returns default background configuration when there is nothing stored', () => {
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 1 });
  });

  it('rejects corrupted background configurations', () => {
    localStorage.setItem('apollo.background', '{no-es-json');
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 1 });
  });

  it('clamps out-of-range background opacity', () => {
    service.saveBackgroundConfig({ enabled: true, image: 'data:image/jpeg;base64,AAAA', opacity: 3 });
    expect(service.loadBackgroundConfig()).toEqual({
      enabled: true,
      image: 'data:image/jpeg;base64,AAAA',
      opacity: 1,
    });
  });

  it('does not enable the background without a valid image', () => {
    service.saveBackgroundConfig({ enabled: true, opacity: 0.5 });
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 0.5 });
  });

  it('migrates background image from the custom theme to global config', () => {
    localStorage.setItem(
      'apollo.customTheme',
      JSON.stringify({
        ...DEFAULT_CUSTOM_THEME,
        backgroundImage: 'data:image/jpeg;base64,AAAA',
        backgroundOpacity: 0.4,
      }),
    );
    const config = service.loadBackgroundConfig();
    expect(config).toEqual({
      enabled: true,
      image: 'data:image/jpeg;base64,AAAA',
      opacity: 0.4,
    });
    expect(service.loadCustomTheme()).toEqual(DEFAULT_CUSTOM_THEME);
  });

  it('does not migrate when the custom theme has no image', () => {
    localStorage.setItem('apollo.customTheme', JSON.stringify(DEFAULT_CUSTOM_THEME));
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 1 });
  });

  it('load/save language', () => {
    expect(service.loadLanguage()).toBe('en');
    service.saveLanguage('es' as any);
    expect(service.loadLanguage()).toBe('es');
    service.saveLanguage('xx' as any);
    expect(service.loadLanguage()).toBe('es');
  });

  it('load/save theme', () => {
    expect(service.loadTheme()).toBeNull();
    service.saveTheme('dark');
    expect(service.loadTheme()).toBe('dark');
    localStorage.setItem('apollo.theme', 'bad');
    expect(service.loadTheme()).toBeNull();
    localStorage.setItem('apollo.theme', 'custom');
    expect(service.loadTheme()).toBe('dark');
    service.saveTheme('custom');
    expect(localStorage.getItem('apollo.theme')).toBe('dark');
  });

  it('load/save volume', () => {
    expect(service.loadVolume()).toBeNull();
    service.saveVolume(0.7);
    expect(service.loadVolume()).toBe(0.7);
    localStorage.setItem('apollo.volume', '2');
    expect(service.loadVolume()).toBeNull();
    localStorage.setItem('apollo.volume', 'nope');
    expect(service.loadVolume()).toBeNull();
  });

  it('load/save previous non-zero volume', () => {
    expect(service.loadPreviousVolume()).toBeNull();
    service.savePreviousVolume(0.6);
    expect(service.loadPreviousVolume()).toBe(0.6);
    service.savePreviousVolume(0);
    expect(service.loadPreviousVolume()).toBe(0.6);
    service.savePreviousVolume(2);
    expect(service.loadPreviousVolume()).toBe(0.6);
    localStorage.setItem('apollo.previousVolume', 'nope');
    expect(service.loadPreviousVolume()).toBeNull();
  });

  it('load/save play mode', () => {
    expect(service.loadPlayMode()).toBeNull();
    service.savePlayMode('loop');
    expect(service.loadPlayMode()).toBe('loop');
    localStorage.setItem('apollo.playMode', 'bad');
    expect(service.loadPlayMode()).toBeNull();
  });

  it('load/save sort', () => {
    expect(service.loadSort()).toBeNull();
    service.saveSort('artist', 'desc');
    expect(service.loadSort()).toEqual({ field: 'artist', direction: 'desc' });
    localStorage.setItem('apollo.sort.field', 'bad');
    expect(service.loadSort()).toBeNull();
  });

  it('load/save search', () => {
    expect(service.loadSearch()).toBe('');
    service.saveSearch('hola');
    expect(service.loadSearch()).toBe('hola');
  });

  it('load/save group mode', () => {
    expect(service.loadGroupMode()).toBeNull();
    service.saveGroupMode('album');
    expect(service.loadGroupMode()).toBe('album');
    service.saveGroupMode('folder');
    expect(service.loadGroupMode()).toBe('folder');
  });

  it('rejects invalid group mode', () => {
    service.saveGroupMode('fake' as any);
    expect(service.loadGroupMode()).toBeNull();
    localStorage.setItem('apollo.groupMode', 'nope');
    expect(service.loadGroupMode()).toBeNull();
  });

  it('load/save group view', () => {
    expect(service.loadGroupView()).toBeNull();
    service.saveGroupView('grid');
    expect(service.loadGroupView()).toBe('grid');
    service.saveGroupView('list');
    expect(service.loadGroupView()).toBe('list');
  });

  it('rejects invalid group view', () => {
    service.saveGroupView('fake' as any);
    expect(service.loadGroupView()).toBeNull();
    localStorage.setItem('apollo.groupView', 'nope');
    expect(service.loadGroupView()).toBeNull();
  });

  it('load/save viz mode and enabled', () => {
    expect(service.loadVizMode()).toBeNull();
    service.saveVizMode('line');
    expect(service.loadVizMode()).toBe('line');
    expect(service.loadVizEnabled()).toBeNull();
    service.saveVizEnabled(false);
    expect(service.loadVizEnabled()).toBeFalse();
  });

  it('load/save panel layout valid', () => {
    service.savePanelLayout({ list: 30, lyrics: 40 } as any);
    expect(service.loadPanelLayout()).toEqual({ list: 30, lyrics: 40 });
  });

  it('persists, validates and clears the resume state', () => {
    const state = {
      songId: 'song-1',
      seconds: 75,
      view: {
        mainView: 'player' as const,
        mobilePanel: 'lyrics' as const,
        rightPanel: 'karaoke' as const,
      },
    };
    expect(service.loadResumeState()).toBeNull();
    service.saveResumeState(state);
    expect(service.loadResumeState()).toEqual(state);

    localStorage.setItem('apollo.resume', '{no-es-json');
    expect(service.loadResumeState()).toBeNull();

    localStorage.setItem(
      'apollo.resume',
      JSON.stringify({ songId: 'song-1', seconds: 10 }),
    );
    expect(service.loadResumeState()).toBeNull();

    service.saveResumeState(state);
    service.saveResumeState({ ...state, seconds: -2 });
    expect(service.loadResumeState()).toEqual(state);

    service.clearResumeState();
    expect(service.loadResumeState()).toBeNull();
    expect(localStorage.getItem('apollo.resume')).toBeNull();
  });

  it('tolerates storage errors when clearing resume state', () => {
    spyOn(Storage.prototype, 'removeItem').and.throwError('quota');
    expect(() => service.clearResumeState()).not.toThrow();
  });

  it('persists the keep-awake switch with off as the default', () => {
    expect(service.loadKeepAwake()).toBeFalse();
    service.saveKeepAwake(true);
    expect(service.loadKeepAwake()).toBeTrue();
    service.saveKeepAwake(false);
    expect(service.loadKeepAwake()).toBeFalse();
    localStorage.setItem('apollo.keepAwake', 'corrupt');
    expect(service.loadKeepAwake()).toBeFalse();
  });
});

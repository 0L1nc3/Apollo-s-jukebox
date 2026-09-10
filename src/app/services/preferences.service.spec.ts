import { PreferencesService } from './preferences.service';
import { DEFAULT_CUSTOM_THEME } from '../models/custom-theme.model';

describe('PreferencesService', () => {
  let service: PreferencesService;

  beforeEach(() => {
    localStorage.clear();
    service = new PreferencesService();
  });

  it('persiste y recupera el modo de visualización', () => {
    expect(service.loadVizMode()).toBeNull();
    service.saveVizMode('radial');
    expect(service.loadVizMode()).toBe('radial');
  });

  it('rechaza modos de visualización no válidos', () => {
    service.saveVizMode('fake' as any);
    expect(service.loadVizMode()).toBeNull();
  });

  it('rechaza valores corruptos almacenados', () => {
    localStorage.setItem('apollo.vizMode', 'no-existe');
    expect(service.loadVizMode()).toBeNull();
  });

  it('rechaza un valor numérico almacenado', () => {
    localStorage.setItem('apollo.vizMode', '42');
    expect(service.loadVizMode()).toBeNull();
  });

  it('persiste y recupera el estado del visualizador', () => {
    expect(service.loadVizEnabled()).toBeNull();
    service.saveVizEnabled(false);
    expect(service.loadVizEnabled()).toBeFalse();
    service.saveVizEnabled(true);
    expect(service.loadVizEnabled()).toBeTrue();
  });

  it('rechaza un valor corrupto de estado del visualizador', () => {
    localStorage.setItem('apollo.vizEnabled', 'quizás');
    expect(service.loadVizEnabled()).toBeNull();
  });

  it('persiste y recupera el layout de paneles', () => {
    expect(service.loadPanelLayout()).toBeNull();
    service.savePanelLayout({ list: 40, lyrics: 30 });
    expect(service.loadPanelLayout()).toEqual({ list: 40, lyrics: 30 });
  });

  it('rechaza un layout de paneles no válido', () => {
    localStorage.setItem('apollo.panelLayout', '{"list":80,"lyrics":40}');
    expect(service.loadPanelLayout()).toBeNull();
  });

  it('rechaza JSON corrupto de layout de paneles', () => {
    localStorage.setItem('apollo.panelLayout', '{no-es-json');
    expect(service.loadPanelLayout()).toBeNull();
  });

  it('persiste y recupera el alto de la portada', () => {
    expect(service.loadCoverPercent()).toBeNull();
    service.saveCoverPercent(40);
    expect(service.loadCoverPercent()).toBe(40);
  });

  it('rechaza altos de portada fuera de rango', () => {
    localStorage.setItem('apollo.coverPercent', '10');
    expect(service.loadCoverPercent()).toBeNull();
    localStorage.setItem('apollo.coverPercent', '80');
    expect(service.loadCoverPercent()).toBeNull();
    localStorage.setItem('apollo.coverPercent', 'todo');
    expect(service.loadCoverPercent()).toBeNull();
  });

  it('cluye el alto de portada al guardar', () => {
    service.saveCoverPercent(5);
    expect(service.loadCoverPercent()).toBe(25);
    service.saveCoverPercent(100);
    expect(service.loadCoverPercent()).toBe(75);
  });

  it('persiste y recupera el tema personalizado', () => {
    expect(service.loadCustomTheme()).toBeNull();
    const theme = {
      ...DEFAULT_CUSTOM_THEME,
      primary: '#123456',
      accent: '#654321',
    };
    service.saveCustomTheme(theme);
    expect(service.loadCustomTheme()).toEqual(theme);
  });

  it('rechaza JSON corrupto de tema personalizado', () => {
    localStorage.setItem('apollo.customTheme', '{no-es-json');
    expect(service.loadCustomTheme()).toBeNull();
  });

  it('rechaza un tema personalizado sin colores válidos', () => {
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

  it('persiste y recupera las columnas visibles del listado', () => {
    expect(service.loadSortColumns()).toEqual(['title', 'artist', 'album']);
    service.saveSortColumns(['title', 'year', 'lastModified']);
    expect(service.loadSortColumns()).toEqual(['title', 'year', 'lastModified']);
  });

  it('descarta columnas no válidas al guardar', () => {
    service.saveSortColumns(['title', 'bogus' as any]);
    expect(service.loadSortColumns()).toEqual(['title']);
  });

  it('vuelve al default con columnas corruptas', () => {
    localStorage.setItem('apollo.sort.columns', '{no-es-json');
    expect(service.loadSortColumns()).toEqual(['title', 'artist', 'album']);
    localStorage.setItem('apollo.sort.columns', '42');
    expect(service.loadSortColumns()).toEqual(['title', 'artist', 'album']);
  });

  it('sanea valores de gradiente no válidos al default', () => {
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

  it('persiste y recupera la configuración de fondo', () => {
    const config = {
      enabled: true,
      image: 'data:image/jpeg;base64,AAAA',
      opacity: 0.4,
    };
    service.saveBackgroundConfig(config);
    expect(service.loadBackgroundConfig()).toEqual(config);
  });

  it('devuelve la configuración de fondo por defecto cuando no hay nada', () => {
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 1 });
  });

  it('rechaza configuraciones de fondo corruptas', () => {
    localStorage.setItem('apollo.background', '{no-es-json');
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 1 });
  });

  it('cluye la opacidad de fondo fuera de rango', () => {
    service.saveBackgroundConfig({ enabled: true, image: 'data:image/jpeg;base64,AAAA', opacity: 3 });
    expect(service.loadBackgroundConfig()).toEqual({
      enabled: true,
      image: 'data:image/jpeg;base64,AAAA',
      opacity: 1,
    });
  });

  it('no habilita el fondo sin imagen válida', () => {
    service.saveBackgroundConfig({ enabled: true, opacity: 0.5 });
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 0.5 });
  });

  it('migra la imagen de fondo del tema custom al config global', () => {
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

  it('no migra cuando el tema custom no tiene imagen', () => {
    localStorage.setItem('apollo.customTheme', JSON.stringify(DEFAULT_CUSTOM_THEME));
    expect(service.loadBackgroundConfig()).toEqual({ enabled: false, opacity: 1 });
  });
});

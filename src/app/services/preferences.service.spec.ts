import { PreferencesService } from './preferences.service';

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
    localStorage.setItem('apollo.panelLayout', '{"list":10,"lyrics":40}');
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
});

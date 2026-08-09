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
});

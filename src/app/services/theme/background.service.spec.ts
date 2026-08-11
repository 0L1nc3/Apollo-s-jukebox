import { TestBed } from '@angular/core/testing';
import { BackgroundService } from './background.service';
import { IBackgroundService } from '../../interfaces/background.interface';
import { ICustomThemeService } from '../../interfaces/custom-theme.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import {
  BACKGROUND_SERVICE,
  CUSTOM_THEME_SERVICE,
  PREFERENCES_SERVICE,
} from '../../interfaces/tokens';
import { BackgroundConfig } from '../../models/background.model';
import { DEFAULT_CUSTOM_THEME } from '../../models/custom-theme.model';

describe('BackgroundService', () => {
  let service: IBackgroundService;
  let customApply: jasmine.Spy;
  const root = () => document.documentElement.style;

  const enabledConfig: BackgroundConfig = {
    enabled: true,
    image: 'data:image/jpeg;base64,AAAA',
    opacity: 1,
  };
  const disabledConfig: BackgroundConfig = { enabled: false, opacity: 1 };

  beforeEach(() => {
    customApply = jasmine.createSpy('apply');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PREFERENCES_SERVICE,
          useValue: { loadBackgroundConfig: () => disabledConfig } as unknown as IPreferencesService,
        },
        {
          provide: CUSTOM_THEME_SERVICE,
          useValue: {
            loadStored: () => DEFAULT_CUSTOM_THEME,
            apply: customApply,
          } as unknown as ICustomThemeService,
        },
        { provide: BACKGROUND_SERVICE, useClass: BackgroundService },
      ],
    });
    service = TestBed.inject(BACKGROUND_SERVICE);
    root().removeProperty('--bg-app');
    root().removeProperty('--bg-image');
    root().removeProperty('--bg-image-opacity');
  });

  it('aplica imagen y overlays translúcidos desde un tinte sólido', () => {
    root().setProperty('--bg-app', '#0a0a0a');
    service.apply('dark', enabledConfig);
    expect(root().getPropertyValue('--bg-image')).toBe('url("data:image/jpeg;base64,AAAA")');
    expect(root().getPropertyValue('--bg-image-opacity')).toBe('1');
    expect(root().getPropertyValue('--bg-app')).toBe('rgba(10, 10, 10, 0.74)');
    expect(root().getPropertyValue('--bg-controls')).toBe('rgba(10, 10, 10, 0.74)');
    expect(root().getPropertyValue('--bg-header')).toBe('rgba(10, 10, 10, 0.4)');
    expect(root().getPropertyValue('--bg-panel')).toBe('rgba(10, 10, 10, 0.4)');
    expect(root().getPropertyValue('--bg-canvas')).toBe('rgba(10, 10, 10, 0.4)');
  });

  it('propaga la opacidad de la imagen', () => {
    root().setProperty('--bg-app', '#0a0a0a');
    service.apply('light', { ...enabledConfig, opacity: 0.3 });
    expect(root().getPropertyValue('--bg-image-opacity')).toBe('0.3');
  });

  it('aplica un gradiente translúcido cuando el tinte es degradado', () => {
    root().setProperty('--bg-app', 'linear-gradient(135deg, #f5f5f7, #d6133a)');
    service.apply('dynamic', enabledConfig);
    expect(root().getPropertyValue('--bg-app')).toBe(
      'linear-gradient(135deg, rgba(245, 245, 247, 0.74), rgba(214, 19, 58, 0.74))',
    );
    expect(root().getPropertyValue('--bg-canvas')).toBe(
      'linear-gradient(135deg, rgba(245, 245, 247, 0.4), rgba(214, 19, 58, 0.4))',
    );
  });

  it('no compone la translucidez en una re-aplicación', () => {
    root().setProperty('--bg-app', '#0a0a0a');
    service.apply('dark', enabledConfig);
    service.apply('dark', enabledConfig);
    expect(root().getPropertyValue('--bg-app')).toBe('rgba(10, 10, 10, 0.74)');
  });

  it('re-muestrea el tinte cuando el tema cambia', () => {
    root().setProperty('--bg-app', '#0a0a0a');
    service.apply('dark', enabledConfig);
    root().setProperty('--bg-app', '#222222');
    service.apply('dark', enabledConfig);
    expect(root().getPropertyValue('--bg-app')).toBe('rgba(34, 34, 34, 0.74)');
  });

  it('desactiva la imagen y quita los overlays', () => {
    root().setProperty('--bg-app', '#0a0a0a');
    service.apply('dark', enabledConfig);
    service.apply('dark', disabledConfig);
    expect(root().getPropertyValue('--bg-image')).toBe('');
    expect(root().getPropertyValue('--bg-app')).toBe('');
    expect(root().getPropertyValue('--bg-controls')).toBe('');
    expect(root().getPropertyValue('--bg-header')).toBe('');
  });

  it('restaura el tema custom al desactivar la imagen', () => {
    root().setProperty('--bg-app', '#0a0a0a');
    service.apply('custom', enabledConfig);
    service.apply('custom', disabledConfig);
    expect(customApply).toHaveBeenCalledWith(DEFAULT_CUSTOM_THEME);
  });
});

import { TestBed } from '@angular/core/testing';
import { CustomThemeService } from './custom-theme.service';
import { IColorPaletteService } from '../../interfaces/color-palette.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { ICustomThemeService } from '../../interfaces/custom-theme.interface';
import {
  COLOR_PALETTE_SERVICE,
  CUSTOM_THEME_SERVICE,
  PREFERENCES_SERVICE,
} from '../../interfaces/tokens';
import { CustomTheme, DEFAULT_CUSTOM_THEME } from '../../models/custom-theme.model';

describe('CustomThemeService', () => {
  let service: ICustomThemeService;
  let appliedPalettes: Record<string, string>[];
  let preferences: IPreferencesService;

  beforeEach(() => {
    appliedPalettes = [];
    preferences = {
      loadCustomTheme: () => null,
      saveCustomTheme: () => {},
    } as unknown as IPreferencesService;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: COLOR_PALETTE_SERVICE,
          useValue: {
            apply: (p: Record<string, string>) => appliedPalettes.push(p),
            clear: () => {},
          } as unknown as IColorPaletteService,
        },
        { provide: PREFERENCES_SERVICE, useValue: preferences },
        { provide: CUSTOM_THEME_SERVICE, useClass: CustomThemeService },
      ],
    });
    service = TestBed.inject(CUSTOM_THEME_SERVICE);
  });

  it('devuelve el default cuando no hay tema guardado', () => {
    expect(service.loadStored()).toEqual(DEFAULT_CUSTOM_THEME);
  });

  it('delega la derivación de tokens al color palette service', () => {
    const theme: CustomTheme = {
      ...DEFAULT_CUSTOM_THEME,
      primary: '#112233',
      accent: '#445566',
    };
    service.apply(theme);
    expect(appliedPalettes.length).toBe(1);
    expect(appliedPalettes[0]['primary']).toBe('#112233');
    expect(appliedPalettes[0]['brandRgb']).toBe('17, 34, 51');
  });

  it('aplica fondo sólido por defecto', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME });
    expect(document.documentElement.style.getPropertyValue('--bg-app')).toBe(
      DEFAULT_CUSTOM_THEME.background,
    );
  });

  it('corrige el color de texto cuando no contrasta con el fondo', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME, background: '#ffffff', text: '#ffffff' });
    expect(appliedPalettes[0]['text']).toBe('#141418');
  });

  it('mantiene el color de texto cuando tiene contraste suficiente', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME, background: '#000000', text: '#ffffff' });
    expect(appliedPalettes[0]['text']).toBe('#ffffff');
  });

  it('aplica gradiente cuando se elige background-primary', () => {
    const theme: CustomTheme = { ...DEFAULT_CUSTOM_THEME, gradientKind: 'background-primary' };
    service.apply(theme);
    expect(document.documentElement.style.getPropertyValue('--bg-app')).toContain(
      'linear-gradient',
    );
  });

  it('hace translúcidos header, letras y portada como la superficie', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME });
    expect(document.documentElement.style.getPropertyValue('--bg-header')).toBe(
      'rgba(245, 245, 247, 0.4)',
    );
    expect(document.documentElement.style.getPropertyValue('--bg-panel')).toBe(
      'rgba(245, 245, 247, 0.4)',
    );
    expect(document.documentElement.style.getPropertyValue('--bg-canvas')).toBe(
      'rgba(245, 245, 247, 0.4)',
    );
  });

  it('mantiene el fondo de app sólido/gradiente sin imagen', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME });
    expect(document.documentElement.style.getPropertyValue('--bg-app')).toBe(
      DEFAULT_CUSTOM_THEME.background,
    );
    expect(document.documentElement.style.getPropertyValue('--bg-canvas')).toBe(
      'rgba(245, 245, 247, 0.4)',
    );
  });

  it('usa un degradado translúcido en las superficies cuando hay degradado', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME, gradientKind: 'background-primary' });
    const expected = 'linear-gradient(135deg, rgba(245, 245, 247, 0.4), rgba(214, 19, 58, 0.4))';
    expect(document.documentElement.style.getPropertyValue('--bg-panel')).toBe(expected);
    expect(document.documentElement.style.getPropertyValue('--bg-header')).toBe(expected);
    expect(document.documentElement.style.getPropertyValue('--bg-canvas')).toBe(expected);
    expect(document.documentElement.style.getPropertyValue('--bg-app')).toContain(
      'linear-gradient',
    );
  });

  it('clear elimina las variables específicas del tema custom', () => {
    service.apply({ ...DEFAULT_CUSTOM_THEME });
    service.clear();
    expect(document.documentElement.style.getPropertyValue('--overlay-backdrop')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--gradient-cover-caption')).toBe('');
  });

  it('save persiste el tema', () => {
    spyOn(preferences, 'saveCustomTheme');
    const theme: CustomTheme = { ...DEFAULT_CUSTOM_THEME };
    service.save(theme);
    expect(preferences.saveCustomTheme).toHaveBeenCalledWith(theme);
    expect(appliedPalettes.length).toBe(1);
  });

  it('toDataUrl rechaza formatos no permitidos', async () => {
    const file = new File(['x'], 'x.txt', { type: 'text/plain' });
    await expectAsync(service.toDataUrl(file)).toBeRejected();
  });

  it('toDataUrl rechaza archivos demasiado grandes', async () => {
    const file = new File([new Uint8Array(11 * 1024 * 1024)], 'big.png', {
      type: 'image/png',
    });
    await expectAsync(service.toDataUrl(file)).toBeRejected();
  });
});
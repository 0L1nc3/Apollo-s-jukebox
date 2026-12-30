import { TestBed } from '@angular/core/testing';
import { CustomThemeService } from './custom-theme.service';
import { CUSTOM_THEME_SERVICE, PREFERENCES_SERVICE, COLOR_PALETTE_SERVICE } from '../../interfaces/tokens';
import { DEFAULT_CUSTOM_THEME } from '../../models/custom-theme.model';

describe('CustomThemeService', () => {
  let service: CustomThemeService;
  let prefs: any;
  let palette: any;

  beforeEach(() => {
    prefs = {
      loadCustomTheme: jasmine.createSpy('loadCustomTheme').and.returnValue(null),
      saveCustomTheme: jasmine.createSpy('saveCustomTheme'),
    };
    palette = { apply: jasmine.createSpy('apply'), clear: jasmine.createSpy('clear') };
    TestBed.configureTestingModule({
      providers: [
        CustomThemeService,
        { provide: CUSTOM_THEME_SERVICE, useExisting: CustomThemeService },
        { provide: PREFERENCES_SERVICE, useValue: prefs },
        { provide: COLOR_PALETTE_SERVICE, useValue: palette },
      ],
    });
    service = TestBed.inject(CustomThemeService);
  });

  it('loadStored returns default when nothing is saved', () => {
    expect(service.loadStored()).toEqual(DEFAULT_CUSTOM_THEME);
  });

  it('save persists and applies', () => {
    service.save(DEFAULT_CUSTOM_THEME);
    expect(prefs.saveCustomTheme).toHaveBeenCalled();
    expect(palette.apply).toHaveBeenCalled();
  });

  it('apply applies palette and variables', () => {
    service.apply(DEFAULT_CUSTOM_THEME);
    expect(palette.apply).toHaveBeenCalled();
  });

  it('clear clears palette', () => {
    service.clear();
    expect(palette.clear).toHaveBeenCalled();
  });
});

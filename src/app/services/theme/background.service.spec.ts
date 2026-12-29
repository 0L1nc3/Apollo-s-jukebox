import { TestBed } from '@angular/core/testing';
import { BackgroundService } from './background.service';
import { BACKGROUND_SERVICE, CUSTOM_THEME_SERVICE, PREFERENCES_SERVICE } from '../../interfaces/tokens';
import { DEFAULT_BACKGROUND_CONFIG } from '../../models/background.model';
import { DEFAULT_CUSTOM_THEME } from '../../models/custom-theme.model';

describe('BackgroundService', () => {
  let service: BackgroundService;
  let prefs: any;
  let customTheme: any;

  beforeEach(() => {
    prefs = { loadBackgroundConfig: jasmine.createSpy('loadBackgroundConfig').and.returnValue({ ...DEFAULT_BACKGROUND_CONFIG }) };
    customTheme = { loadStored: jasmine.createSpy('loadStored').and.returnValue(DEFAULT_CUSTOM_THEME), apply: jasmine.createSpy('apply') };
    TestBed.configureTestingModule({
      providers: [
        BackgroundService,
        { provide: BACKGROUND_SERVICE, useExisting: BackgroundService },
        { provide: PREFERENCES_SERVICE, useValue: prefs },
        { provide: CUSTOM_THEME_SERVICE, useValue: customTheme },
      ],
    });
    service = TestBed.inject(BackgroundService);
  });

  it('apply without an image does not break', () => {
    service.apply('dark');
    expect(prefs.loadBackgroundConfig).toHaveBeenCalled();
  });

  it('apply with an image sets variables', () => {
    prefs.loadBackgroundConfig.and.returnValue({ enabled: true, image: 'data:image/png;base64,abc', opacity: 0.5 });
    service.apply('dark');
    expect(document.documentElement.style.getPropertyValue('--bg-image')).toContain('url(');
    service.apply('dark', { enabled: false, opacity: 1 } as any);
  });

  it('removeOverlays with custom theme reapplies the custom theme', () => {
    prefs.loadBackgroundConfig.and.returnValue({ enabled: true, image: 'data:image/png;base64,abc', opacity: 0.5 });
    service.apply('custom');
    prefs.loadBackgroundConfig.and.returnValue({ enabled: false, opacity: 1 });
    service.apply('custom');
    expect(customTheme.apply).toHaveBeenCalled();
  });

  it('apply uses config passed as a parameter', () => {
    service.apply('dark', { enabled: true, image: 'data:image/png;base64,abc', opacity: 0.2 } as any);
    expect(document.documentElement.style.getPropertyValue('--bg-image')).toContain('url(');
  });
});

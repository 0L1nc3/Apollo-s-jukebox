import { TestBed } from '@angular/core/testing';
import { UiI18nService } from './ui-i18n.service';
import { PREFERENCES_SERVICE } from '../interfaces/tokens';

describe('UiI18nService', () => {
  let service: UiI18nService;
  let prefs: { loadLanguage: jasmine.Spy };
  let originalLang: string;

  beforeEach(() => {
    originalLang = document.documentElement.lang;
    prefs = { loadLanguage: jasmine.createSpy('loadLanguage').and.returnValue('es') };
    TestBed.configureTestingModule({
      providers: [
        UiI18nService,
        { provide: PREFERENCES_SERVICE, useValue: prefs },
      ],
    });
    service = TestBed.inject(UiI18nService);
  });

  afterEach(() => {
    document.documentElement.lang = originalLang;
  });

  it('initializes the selected language on the document element', () => {
    expect(service.lang()).toBe('es');
    expect(document.documentElement.lang).toBe('es');
  });

  it('updates document.lang when the language changes and ignores invalid codes', () => {
    service.setLang('ja');
    expect(service.lang()).toBe('ja');
    expect(document.documentElement.lang).toBe('ja');

    service.setLang('xx' as any);
    expect(service.lang()).toBe('ja');
    expect(document.documentElement.lang).toBe('ja');
  });

  it('interpolates translation parameters and falls back to the key', () => {
    expect(service.t('batch.selectedCount', { count: 3 })).toContain('3');
    expect(service.t('missing.key')).toBe('missing.key');
  });
});

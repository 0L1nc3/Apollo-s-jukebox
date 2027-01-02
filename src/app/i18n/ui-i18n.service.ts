import { Injectable, inject, signal } from '@angular/core';
import { LanguageCode } from '../models/song.model';
import { DEFAULT_LANGUAGE, isLanguageCode } from '../models/language.model';
import { IPreferencesService } from '../interfaces/preferences.interface';
import { PREFERENCES_SERVICE } from '../interfaces/tokens';
import { IUiI18nService } from './i18n.interface';
import { UI_DICTIONARIES, FALLBACK_LANG } from './dictionaries';

@Injectable()
export class UiI18nService implements IUiI18nService {
  private readonly preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private readonly langSignal = signal<LanguageCode>(DEFAULT_LANGUAGE);

  readonly lang = this.langSignal.asReadonly();

  constructor() {
    this.langSignal.set(this.preferences.loadLanguage());
    this.applyDocumentLang(this.langSignal());
  }

  t(key: string, params?: Record<string, string | number>): string {
    const dict =
      UI_DICTIONARIES[this.langSignal()] ??
      UI_DICTIONARIES[DEFAULT_LANGUAGE] ??
      UI_DICTIONARIES[FALLBACK_LANG];
    const lookup = dict as Record<string, string>;
    const lookupDefault = UI_DICTIONARIES[DEFAULT_LANGUAGE] as Record<string, string>;
    const lookupFallback = UI_DICTIONARIES[FALLBACK_LANG] as Record<string, string>;
    let value = lookup[key] ?? lookupDefault[key] ?? lookupFallback[key] ?? key;
    if (params) {
      for (const paramKey of Object.keys(params)) {
        value = value.replace(`{${paramKey}}`, String(params[paramKey]));
      }
    }
    return value;
  }

  setLang(lang: LanguageCode): void {
    if (!isLanguageCode(lang)) return;
    this.langSignal.set(lang);
    this.applyDocumentLang(lang);
  }

  private applyDocumentLang(lang: LanguageCode): void {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }
}
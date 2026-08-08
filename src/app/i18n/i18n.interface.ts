import { Signal } from '@angular/core';
import { LanguageCode } from '../models/song.model';

export interface IUiI18nService {
  readonly lang: Signal<LanguageCode>;
  t(key: string, params?: Record<string, string | number>): string;
  setLang(lang: LanguageCode): void;
}
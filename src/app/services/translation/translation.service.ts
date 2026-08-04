import { Injectable, inject } from '@angular/core';
import { LanguageCode } from '../../models/song.model';
import { ITranslationService } from '../../interfaces/translation-service.interface';
import { ITranslationProvider } from '../../interfaces/translation-provider.interface';
import { TRANSLATION_PROVIDER } from '../../interfaces/tokens';

const CHUNK_SIZE = 40;
const SEPARATOR = '\n---\n';

@Injectable({ providedIn: 'root' })
export class TranslationService implements ITranslationService {
  private providers = inject<ITranslationProvider[]>(TRANSLATION_PROVIDER);
  private cache = new Map<string, string>();

  async translate(text: string, target: LanguageCode): Promise<string | null> {
    const key = `${target}|${text}`;
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;
    for (const provider of this.providers) {
      try {
        const result = await provider.translate(text, target);
        if (result !== null) {
          this.cache.set(key, result);
          return result;
        }
      } catch {
        continue;
      }
    }
    return null;
  }

  async translateLines(lines: string[], target: LanguageCode): Promise<(string | null)[]> {
    const result: (string | null)[] = [];
    for (let i = 0; i < lines.length; i += CHUNK_SIZE) {
      const slice = lines.slice(i, i + CHUNK_SIZE);
      const joined = slice.join(SEPARATOR);
      const translated = await this.translate(joined, target);
      if (translated === null) {
        for (const line of slice) {
          result.push(await this.translate(line, target));
        }
      } else {
        const parts = translated.split(SEPARATOR);
        for (let j = 0; j < slice.length; j++) {
          const part = parts[j];
          result.push(part !== undefined && part.trim() ? part : null);
        }
      }
    }
    return result;
  }
}
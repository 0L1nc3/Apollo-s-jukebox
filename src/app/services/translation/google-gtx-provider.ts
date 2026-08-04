import { Injectable } from '@angular/core';
import { LanguageCode } from '../../models/song.model';
import { ITranslationProvider } from '../../interfaces/translation-provider.interface';

@Injectable()
export class GoogleGtxProvider implements ITranslationProvider {
  async translate(text: string, target: LanguageCode): Promise<string | null> {
    try {
      const params = new URLSearchParams({
        client: 'gtx',
        sl: 'auto',
        tl: target,
        dt: 't',
        q: text,
      });
      const res = await fetch(`https://translate.googleapis.com/translate_a/single?${params}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
      const segments = data[0] as string[][];
      const translated = segments
        .map((seg) => (typeof seg[0] === 'string' ? seg[0] : ''))
        .join('');
      return translated ? translated : null;
    } catch {
      return null;
    }
  }
}

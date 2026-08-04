import { Injectable } from '@angular/core';
import { LanguageCode } from '../../models/song.model';
import { ITranslationProvider } from '../../interfaces/translation-provider.interface';

@Injectable()
export class EdgeTranslateProvider implements ITranslationProvider {
  async translate(text: string, target: LanguageCode): Promise<string | null> {
    try {
      const authRes = await fetch('https://edge.microsoft.com/translate/auth', {
        method: 'POST',
      });
      if (!authRes.ok) return null;
      const token = (await authRes.text()).trim();
      if (!token) return null;

      const url = `https://edge.microsoft.com/translate?from=auto&to=${target}&text=${encodeURIComponent(text)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      const data = await res.json();
      const translated: unknown = data?.[0]?.translations?.[0]?.text;
      return typeof translated === 'string' && translated ? translated : null;
    } catch {
      return null;
    }
  }
}

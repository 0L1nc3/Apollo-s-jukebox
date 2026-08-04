import { Injectable, inject } from '@angular/core';
import { LyricLine } from '../../models/song.model';
import { ILyricsService } from '../../interfaces/lyrics-service.interface';
import { ILyricsProvider, LyricsResult, LyricsQuery } from '../../interfaces/lyrics-provider.interface';
import { LYRICS_PROVIDER, PREFERENCES_SERVICE } from '../../interfaces/tokens';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { parseLRC } from '../../utils/lrc-utils';

@Injectable({ providedIn: 'root' })
export class LyricsService implements ILyricsService {
  private providers = inject<ILyricsProvider[]>(LYRICS_PROVIDER);
  private preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);

  parseLRC(content: string): LyricLine[] {
    return parseLRC(content);
  }

  async searchLyricsOnline(query: LyricsQuery): Promise<LyricsResult | null> {
    const lang = query.lang ?? this.preferences.loadLanguage();
    const resolved: LyricsQuery = { ...query, lang };
    for (const provider of this.providers) {
      try {
        const result = await provider.fetchLyrics(resolved);
        if (result) return result;
      } catch {
        continue;
      }
    }
    return null;
  }
}

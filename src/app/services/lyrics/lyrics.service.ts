import { Injectable, inject } from '@angular/core';
import { LyricLine } from '../../models/song.model';
import { ILyricsService } from '../../interfaces/lyrics-service.interface';
import { ILyricsProvider, LyricsResult } from '../../interfaces/lyrics-provider.interface';
import { LYRICS_PROVIDER } from '../../interfaces/tokens';
import { parseLRC } from '../../utils/lrc-utils';

@Injectable({ providedIn: 'root' })
export class LyricsService implements ILyricsService {
  private providers = inject<ILyricsProvider[]>(LYRICS_PROVIDER);

  parseLRC(content: string): LyricLine[] {
    return parseLRC(content);
  }

  async searchLyricsOnline(artist: string, title: string, album?: string): Promise<LyricsResult | null> {
    for (const provider of this.providers) {
      try {
        const result = await provider.fetchLyrics(artist, title, album);
        if (result) return result;
      } catch {
        continue;
      }
    }
    return null;
  }
}
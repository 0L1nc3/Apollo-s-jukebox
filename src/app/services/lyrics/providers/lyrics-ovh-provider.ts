import { Injectable } from '@angular/core';
import { ILyricsProvider, LyricsResult, LyricsQuery } from '../../../interfaces/lyrics-provider.interface';

@Injectable()
export class LyricsOvhProvider implements ILyricsProvider {
  async fetchLyrics(query: LyricsQuery): Promise<LyricsResult | null> {
    try {
      const res = await fetch(
        `https://api.lyrics.ovh/v1/${encodeURIComponent(query.artist)}/${encodeURIComponent(query.title)}`,
      );
      if (!res.ok) return null;
      const data = await res.json();
      if (data.lyrics && data.lyrics.length > 3) {
        return { raw: data.lyrics, timings: [], source: 'lyrics.ovh' };
      }
      return null;
    } catch {
      return null;
    }
  }
}
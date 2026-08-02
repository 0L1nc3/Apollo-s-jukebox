import { Injectable } from '@angular/core';
import { ILyricsProvider, LyricsResult } from '../../../interfaces/lyrics-provider.interface';
import { parseLRC } from '../../../utils/lrc-utils';

@Injectable()
export class LRCLIBProvider implements ILyricsProvider {
  async fetchLyrics(artist: string, title: string, album?: string): Promise<LyricsResult | null> {
    const params = new URLSearchParams({ artist_name: artist, track_name: title });
    if (album && album !== 'Desconocido') params.set('album_name', album);
    try {
      const res = await fetch(`https://lrclib.net/api/get?${params}`, {
        headers: { 'User-Agent': 'KaraokeApp/1.0' },
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.syncedLyrics) {
        const parsed = parseLRC(data.syncedLyrics);
        if (parsed.length > 0) {
          return { raw: data.syncedLyrics, timings: parsed, source: 'LRCLIB (sincronizada)' };
        }
      }
      if (data.plainLyrics) {
        return { raw: data.plainLyrics, timings: [], source: 'LRCLIB' };
      }
      return null;
    } catch {
      return null;
    }
  }
}

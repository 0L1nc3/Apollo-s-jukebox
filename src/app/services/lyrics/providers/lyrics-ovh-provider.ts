import { Injectable } from '@angular/core';
import {
  ILyricsProvider,
  LyricsOption,
  LyricsResult,
  LyricsQuery,
} from '../../../interfaces/lyrics-provider.interface';
import { previewLines } from '../../../utils/lyrics-preview';

@Injectable()
export class LyricsOvhProvider implements ILyricsProvider {
  async fetchLyrics(query: LyricsQuery): Promise<LyricsResult | null> {
    return this.search(query);
  }

  async fetchCandidates(query: LyricsQuery): Promise<LyricsOption[]> {
    const result = await this.search(query);
    return result ? [this.toOption(result)] : [];
  }

  private async search(query: LyricsQuery): Promise<LyricsResult | null> {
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

  private toOption(result: LyricsResult): LyricsOption {
    return {
      result,
      title: undefined,
      artist: undefined,
      album: undefined,
      duration: undefined,
      synced: result.timings.length > 0,
      preview: previewLines(result.raw),
    };
  }
}
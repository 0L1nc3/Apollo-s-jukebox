import { Injectable } from '@angular/core';
import { ILyricsProvider, LyricsResult, LyricsQuery } from '../../../interfaces/lyrics-provider.interface';
import { parseLRC } from '../../../utils/lrc-utils';
import { extractFromFileName } from '../../../utils/filename-parse';

interface TrackRecord {
  id: number;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  instrumental?: boolean;
  syncedLyrics?: string;
  plainLyrics?: string;
  duration?: number;
}

export type { TrackRecord };

const ROMANIZED_MARKER = /\(romantiz[ea]d\)/i;
const ALBUM_SUFFIX = / - (single|ep)$/i;

@Injectable()
export class LRCLIBProvider implements ILyricsProvider {
  async fetchLyrics(query: LyricsQuery): Promise<LyricsResult | null> {
    return this.searchOriginal(query);
  }

  private async searchOriginal(query: LyricsQuery): Promise<LyricsResult | null> {
    try {
      const exact = await this.getExact(query);
      if (exact) return exact;

      const best = await this.findBest(query);
      if (best) return best;

      if (query.fileName) {
        const parsed = extractFromFileName(query.fileName);
        if (
          parsed &&
          (parsed.artist !== query.artist || parsed.title !== query.title)
        ) {
          return this.findBest({
            ...query,
            artist: parsed.artist,
            title: parsed.title,
            album: undefined,
            fileName: undefined,
          });
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  private async getExact(query: LyricsQuery): Promise<LyricsResult | null> {
    const params = new URLSearchParams({ artist_name: query.artist, track_name: query.title });
    if (query.album && query.album !== 'Desconocido') params.set('album_name', query.album);
    if (query.duration) params.set('duration', String(query.duration));
    const record = await this.getRecord(`/api/get?${params}`);
    if (!record || record.instrumental || this.isRomanized(record)) return null;
    return this.fromRecord(record, 'LRCLIB');
  }

  private async findBest(query: LyricsQuery): Promise<LyricsResult | null> {
    const params = new URLSearchParams({ track_name: query.title, artist_name: query.artist });
    if (query.album && query.album !== 'Desconocido') params.set('album_name', query.album);
    try {
      const list = await this.searchRecords(params);
      const scored = this.scoreRecords(list, query);
      for (const record of scored) {
        const result = this.fromRecord(record, 'LRCLIB');
        if (result) return result;
      }
      return null;
    } catch {
      return null;
    }
  }

  private scoreRecords(records: TrackRecord[], query: LyricsQuery): TrackRecord[] {
    const normTitle = normalize(query.title);
    const normArtist = normalize(query.artist);
    const artistKnown = normArtist !== 'desconocido' && normArtist !== '';
    const album = query.album && query.album !== 'Desconocido' ? query.album : '';

    const queryDuration = query.duration;
    const withScore = records
      .filter((r) => !r.instrumental && !this.isRomanized(r) && this.hasLyrics(r))
      .filter((r) => this.structurallyMatches(r, normTitle, normArtist, artistKnown))
      .map((r) => ({
        record: r,
        score: this.scoreRecord(r, normTitle, normArtist, album, queryDuration),
      }))
      .sort((a, b) => b.score - a.score);
    return withScore.map((s) => s.record);
  }

  private structurallyMatches(
    record: TrackRecord,
    normTitle: string,
    normArtist: string,
    artistKnown: boolean,
  ): boolean {
    const title = normalize(record.trackName ?? '');
    if (normTitle && title !== normTitle && !title.startsWith(normTitle) && !normTitle.startsWith(title)) {
      return false;
    }
    if (artistKnown && normalize(record.artistName ?? '') !== normArtist) return false;
    return true;
  }

  private scoreRecord(
    record: TrackRecord,
    normTitle: string,
    normArtist: string,
    album: string,
    queryDuration: number | undefined,
  ): number {
    const title = normalize(record.trackName ?? '');
    const artist = normalize(record.artistName ?? '');
    const albumName = normalize(record.albumName ?? '');
    let score = 0;

    if (title) {
      if (title === normTitle) score += 10;
      else if (title.startsWith(normTitle) || normTitle.startsWith(title)) score += 6;
      else if (normTitle && title.includes(normTitle)) score += 3;
    }
    if (artist) {
      if (artist === normArtist) score += 10;
      else if (normArtist && artist.includes(normArtist)) score += 5;
    }
    if (album) {
      const normAlbum = normalize(album);
      if (albumName === normAlbum) score += 5;
      else if (albumName && normAlbum && albumName.includes(normAlbum)) score += 3;
      if (record.albumName && ALBUM_SUFFIX.test(record.albumName)) score -= 2;
    }
    if (queryDuration && record.duration) {
      const diff = Math.abs(record.duration - queryDuration);
      score += durationScore(diff);
    }
    if (record.syncedLyrics) score += 2;
    return score;
  }

  private hasLyrics(record: TrackRecord): boolean {
    return !!record.syncedLyrics || !!record.plainLyrics;
  }

  private isRomanized(record: TrackRecord): boolean {
    return ROMANIZED_MARKER.test(`${record.trackName ?? ''} ${record.albumName ?? ''}`);
  }

  private fromRecord(record: TrackRecord | null | undefined, source: string): LyricsResult | null {
    if (!record) return null;
    if (record.syncedLyrics) {
      const parsed = parseLRC(record.syncedLyrics);
      if (parsed.length > 0) {
        return { raw: record.syncedLyrics, timings: parsed, source: `${source} (sincronizada)` };
      }
    }
    if (record.plainLyrics) {
      return { raw: record.plainLyrics, timings: [], source };
    }
    return null;
  }

  private async getRecord(url: string): Promise<TrackRecord | null> {
    const res = await fetch(`https://lrclib.net${url}`);
    if (!res.ok) return null;
    return (await res.json()) as TrackRecord;
  }

  private async searchRecords(params: URLSearchParams): Promise<TrackRecord[]> {
    const res = await fetch(`https://lrclib.net/api/search?${params}`);
    if (!res.ok) return [];
    const data = (await res.json()) as TrackRecord[];
    return Array.isArray(data) ? data : [];
  }
}

function durationScore(diff: number): number {
  if (diff <= 2) return 6;
  return Math.max(0, 6 - diff / 10);
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

import { Song } from '../models/song.model';
import { LyricsQuery } from '../interfaces/lyrics-provider.interface';
import { extractFromFileName } from './filename-parse';

export function buildLyricsQuery(song: Song, overrides?: Partial<LyricsQuery>): LyricsQuery {
  const parsed = extractFromFileName(song.fileName);
  const base: LyricsQuery = {
    artist: song.artist?.trim() || parsed?.artist || '',
    title: song.title?.trim() || parsed?.title || song.fileName,
    album: song.album,
    duration: song.duration,
    fileName: song.fileName,
    mode: 'original',
  };
  return { ...base, ...overrides };
}

export function prefillQueryFields(song: Song): { artist: string; title: string; album: string } {
  const parsed = extractFromFileName(song.fileName);
  return {
    artist: song.artist?.trim() || parsed?.artist || '',
    title: song.title?.trim() || parsed?.title || song.fileName,
    album: song.album ?? '',
  };
}

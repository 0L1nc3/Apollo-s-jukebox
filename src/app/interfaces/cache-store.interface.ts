import { Song, LyricLine } from '../models/song.model';

export interface ICacheStore {
  saveSongs(songs: Song[]): Promise<void>;
  loadSongs(): Promise<Song[]>;
  hasCachedSongs(): Promise<boolean>;
  clearCache(): Promise<void>;
  getCachedCount(): Promise<number>;
  updateSongLyrics(
    id: string,
    lyricsRaw?: string,
    lrcTimings?: LyricLine[],
  ): Promise<void>;
}

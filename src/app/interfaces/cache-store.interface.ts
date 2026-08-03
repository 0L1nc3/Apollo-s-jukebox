import { Song, LyricLine } from '../models/song.model';
import { ColorPalette } from './color-palette.interface';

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
  updateSongPalette(id: string, palette: ColorPalette): Promise<void>;
}

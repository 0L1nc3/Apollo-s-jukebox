import { Song } from '../models/song.model';

export interface ICacheStore {
  saveSongs(songs: Song[]): Promise<void>;
  loadSongs(): Promise<Song[]>;
  hasCachedSongs(): Promise<boolean>;
  clearCache(): Promise<void>;
  getCachedCount(): Promise<number>;
}

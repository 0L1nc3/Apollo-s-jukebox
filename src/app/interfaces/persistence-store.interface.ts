import { SavedFolder, SongMeta } from '../services/persistence-db';

export interface IPersistenceStore {
  saveFolder(folder: SavedFolder): Promise<void>;
  loadFolder(): Promise<SavedFolder | null>;
  clearFolder(): Promise<void>;
  hasFolder(): Promise<boolean>;
  saveSongMeta(id: string, meta: Omit<SongMeta, 'id'>): Promise<void>;
  getSongMeta(id: string): Promise<SongMeta | null>;
  getSongMetaBulk(ids: string[]): Promise<Map<string, SongMeta>>;
  updateSongMeta(id: string, partial: Partial<SongMeta>): Promise<void>;
}
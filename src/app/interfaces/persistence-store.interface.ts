import { SavedFolder, SongMeta } from '../services/persistence-db';

export interface IPersistenceStore {
  saveFolder(folder: SavedFolder): Promise<void>;
  loadFolder(): Promise<SavedFolder | null>;
  saveSongMeta(id: string, meta: Omit<SongMeta, 'id'>): Promise<void>;
  getSongMetaBulk(ids: string[]): Promise<Map<string, SongMeta>>;
  updateSongMeta(id: string, partial: Partial<SongMeta>): Promise<void>;
  getAllSongMetaIds(): Promise<string[]>;
  deleteSongMetaBulk(ids: string[]): Promise<void>;
}
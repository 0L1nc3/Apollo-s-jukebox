import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { ColorPalette } from '../interfaces/color-palette.interface';
import { LyricLine } from '../models/song.model';

export interface CatalogEntry {
  id: string;
  fileName: string;
  relativePath?: string;
  lastModified?: number;
}

export interface SavedFolder {
  id: 'default';
  name?: string;
  handle?: FileSystemDirectoryHandle;
  catalog: CatalogEntry[];
}

export interface SongMeta {
  id: string;
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  year?: number;
  duration?: number;
  coverData?: ArrayBuffer;
  coverType?: string;
  lyricsRaw?: string;
  lrcTimings?: LyricLine[];
  embeddedLyrics?: boolean;
  palette?: ColorPalette;
}

export interface PersistenceDB extends DBSchema {
  folder: {
    key: string;
    value: SavedFolder;
  };
  'song-meta': {
    key: string;
    value: SongMeta;
  };
}

export const DB_NAME = 'karaoke-cache';
export const FOLDER_STORE = 'folder';
export const META_STORE = 'song-meta';
export const DB_VERSION = 2;

export async function openPersistenceDB(): Promise<IDBPDatabase<PersistenceDB>> {
  return openDB<PersistenceDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion) {
      // v1 almacenaba el audio completo (store "songs" con fileData).
      // Se elimina: el catálogo ahora es ligero y el audio nunca se persiste.
      const names = db.objectStoreNames as unknown as { contains(name: string): boolean };
      if (oldVersion < 2 && names.contains('songs')) {
        (db as unknown as { deleteObjectStore(name: string): void }).deleteObjectStore('songs');
      }
      if (!db.objectStoreNames.contains(FOLDER_STORE)) {
        db.createObjectStore(FOLDER_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'id' });
      }
    },
  });
}
import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { ColorPalette } from '../interfaces/color-palette.interface';

export interface StoredSong {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  duration: number;
  fileName: string;
  relativePath?: string;
  fileType: string;
  fileData: ArrayBuffer;
  coverData?: ArrayBuffer;
  coverType?: string;
  lyricsRaw?: string;
  lrcTimings?: { time: number; text: string }[];
  palette?: ColorPalette;
}

export interface SaveEntry {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  duration: number;
  fileName: string;
  relativePath?: string;
  fileType: string;
  file: File;
  coverData?: ArrayBuffer;
  coverType?: string;
  lyricsRaw?: string;
  lrcTimings?: { time: number; text: string }[];
  palette?: ColorPalette;
}

export interface KaraokeDB extends DBSchema {
  songs: {
    key: string;
    value: StoredSong;
  };
}

export const DB_NAME = 'karaoke-cache';
export const STORE_NAME = 'songs';
export const DB_VERSION = 1;

export async function openCacheDB(): Promise<IDBPDatabase<KaraokeDB>> {
  return openDB<KaraokeDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    },
  });
}

import { Injectable } from '@angular/core';
import { Song } from '../models/song.model';
import { ICacheStore } from '../interfaces/cache-store.interface';
import { ColorPalette } from '../interfaces/color-palette.interface';

interface StoredSong {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  duration: number;
  fileName: string;
  fileType: string;
  fileData: ArrayBuffer;
  coverData?: ArrayBuffer;
  coverType?: string;
  lyricsRaw?: string;
  lrcTimings?: { time: number; text: string }[];
  palette?: ColorPalette;
}

const DB_NAME = 'karaoke-cache';
const STORE_NAME = 'songs';
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

@Injectable({ providedIn: 'root' })
export class CacheService implements ICacheStore {

  async saveSongs(songs: Song[]): Promise<void> {
    const entries: StoredSong[] = await Promise.all(
      songs.map(async (song) => {
        let coverData: ArrayBuffer | undefined;
        let coverType: string | undefined;
        if (song.coverUrl) {
          try {
            const res = await fetch(song.coverUrl);
            const blob = await res.blob();
            coverData = await blob.arrayBuffer();
            coverType = blob.type;
          } catch {}
        }
        return {
          id: song.id,
          title: song.title,
          artist: song.artist,
          album: song.album,
          year: song.year,
          genre: song.genre,
          duration: song.duration,
          fileName: song.file.name,
          fileType: song.file.type,
          fileData: await song.file.arrayBuffer(),
          coverData,
          coverType,
          lyricsRaw: song.lyricsRaw,
          lrcTimings: song.lrcTimings,
          palette: song.palette,
        };
      })
    );

    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const e of entries) store.put(e);

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async loadSongs(): Promise<Song[]> {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const all: StoredSong[] = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    if (!all || all.length === 0) return [];

    return all.map(s => {
      const file = new File([s.fileData], s.fileName, { type: s.fileType });
      let coverUrl: string | undefined;
      if (s.coverData && s.coverType) {
        const blob = new Blob([s.coverData], { type: s.coverType });
        coverUrl = URL.createObjectURL(blob);
      }
      return {
        id: s.id,
        title: s.title,
        artist: s.artist,
        album: s.album,
        year: s.year,
        genre: s.genre,
        duration: s.duration,
        file,
        url: URL.createObjectURL(file),
        coverUrl,
        lyricsRaw: s.lyricsRaw,
        lrcTimings: s.lrcTimings,
        palette: s.palette,
      } satisfies Song;
    });
  }

  async updateSongLyrics(
    id: string,
    lyricsRaw?: string,
    lrcTimings?: { time: number; text: string }[],
  ): Promise<void> {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const existing = await new Promise<StoredSong | undefined>((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!existing) {
      db.close();
      return;
    }
    if (lyricsRaw !== undefined) existing.lyricsRaw = lyricsRaw;
    if (lrcTimings !== undefined) existing.lrcTimings = lrcTimings;
    store.put(existing);

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async updateSongPalette(id: string, palette: ColorPalette): Promise<void> {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const existing = await new Promise<StoredSong | undefined>((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    if (!existing) {
      db.close();
      return;
    }
    existing.palette = palette;
    store.put(existing);

    return new Promise((resolve, reject) => {
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async hasCachedSongs(): Promise<boolean> {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const count = await new Promise<number>((resolve, reject) => {
      const req = store.count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return count > 0;
  }

  async clearCache(): Promise<void> {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async getCachedCount(): Promise<number> {
    const db = await openDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    return new Promise((resolve, reject) => {
      const req = store.count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
}

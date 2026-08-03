import { Injectable } from '@angular/core';
import { openDB, DBSchema, IDBPDatabase } from 'idb';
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

interface KaraokeDB extends DBSchema {
  songs: {
    key: string;
    value: StoredSong;
  };
}

const DB_NAME = 'karaoke-cache';
const STORE_NAME = 'songs';
const DB_VERSION = 1;

async function openDBInstance(): Promise<IDBPDatabase<KaraokeDB>> {
  return openDB<KaraokeDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    },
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

    const db = await openDBInstance();
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      await store.clear();
      for (const e of entries) await store.put(e);
      await tx.done;
    } finally {
      db.close();
    }
  }

  async loadSongs(): Promise<Song[]> {
    const db = await openDBInstance();
    try {
      const all = await db.getAll(STORE_NAME);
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
    } finally {
      db.close();
    }
  }

  async updateSongLyrics(
    id: string,
    lyricsRaw?: string,
    lrcTimings?: { time: number; text: string }[],
  ): Promise<void> {
    const db = await openDBInstance();
    try {
      const existing = await db.get(STORE_NAME, id);
      if (!existing) return;
      if (lyricsRaw !== undefined) existing.lyricsRaw = lyricsRaw;
      if (lrcTimings !== undefined) existing.lrcTimings = lrcTimings;
      await db.put(STORE_NAME, existing);
    } finally {
      db.close();
    }
  }

  async updateSongPalette(id: string, palette: ColorPalette): Promise<void> {
    const db = await openDBInstance();
    try {
      const existing = await db.get(STORE_NAME, id);
      if (!existing) return;
      existing.palette = palette;
      await db.put(STORE_NAME, existing);
    } finally {
      db.close();
    }
  }

  async hasCachedSongs(): Promise<boolean> {
    const db = await openDBInstance();
    try {
      const count = await db.count(STORE_NAME);
      return count > 0;
    } finally {
      db.close();
    }
  }

  async clearCache(): Promise<void> {
    const db = await openDBInstance();
    try {
      await db.clear(STORE_NAME);
    } finally {
      db.close();
    }
  }

  async getCachedCount(): Promise<number> {
    const db = await openDBInstance();
    try {
      return await db.count(STORE_NAME);
    } finally {
      db.close();
    }
  }
}

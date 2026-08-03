import { Injectable } from '@angular/core';
import { Song } from '../models/song.model';
import { ICacheStore } from '../interfaces/cache-store.interface';
import { ColorPalette } from '../interfaces/color-palette.interface';
import {
  STORE_NAME,
  openCacheDB,
  StoredSong,
  SaveEntry,
} from './cache-db';

const SAVE_BATCH_SIZE = 5;
const LOAD_BATCH_SIZE = 10;
const WORKER_TIMEOUT = 60000;

interface WorkerProgress {
  type: 'progress';
  done: number;
  total: number;
}
interface WorkerDone {
  type: 'done';
}
interface WorkerError {
  type: 'error';
  error: string;
}
type CacheWorkerMessage = WorkerProgress | WorkerDone | WorkerError;

@Injectable({ providedIn: 'root' })
export class CacheService implements ICacheStore {
  private countPromise: Promise<number> | null = null;
  private cacheWorker: Worker | null | undefined;

  async saveSongs(
    songs: Song[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<void> {
    const worker = this.getWorker();
    if (worker) {
      try {
        await this.saveSongsViaWorker(worker, songs, onProgress);
        this.invalidateCount();
        return;
      } catch {
        /* fallback al main thread */
      }
    }
    await this.saveSongsMainThread(songs, onProgress);
    this.invalidateCount();
  }

  private async saveSongsMainThread(
    songs: Song[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<void> {
    const db = await openCacheDB();
    try {
      let cleared = false;
      for (let i = 0; i < songs.length; i += SAVE_BATCH_SIZE) {
        const batch = songs.slice(i, i + SAVE_BATCH_SIZE);
        const entries = await Promise.all(
          batch.map((song) => this.toStoredSong(song)),
        );
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        if (!cleared) {
          await store.clear();
          cleared = true;
        }
        for (const e of entries) await store.put(e);
        await tx.done;
        onProgress?.(
          Math.min(i + SAVE_BATCH_SIZE, songs.length),
          songs.length,
        );
      }
    } finally {
      db.close();
    }
  }

  private getWorker(): Worker | null {
    if (this.cacheWorker !== undefined) return this.cacheWorker;
    try {
      const worker = new Worker(
        new URL('./cache.worker', import.meta.url),
        { type: 'module' },
      );
      worker.onerror = () => {
        this.terminateWorker();
      };
      this.cacheWorker = worker;
    } catch {
      this.cacheWorker = null;
    }
    return this.cacheWorker;
  }

  private async saveSongsViaWorker(
    worker: Worker,
    songs: Song[],
    onProgress?: (done: number, total: number) => void,
  ): Promise<void> {
    const entries = await this.buildSaveEntries(songs);
    const covers = entries
      .map((e) => e.coverData)
      .filter((c): c is ArrayBuffer => !!c);

    return new Promise<void>((resolve, reject) => {
      let finished = false;
      const timeout = window.setTimeout(() => {
        if (finished) return;
        finished = true;
        worker.onmessage = null;
        reject(new Error('cache worker timeout'));
      }, WORKER_TIMEOUT);

      worker.onmessage = (e: MessageEvent<CacheWorkerMessage>) => {
        const msg = e.data;
        if (msg.type === 'progress') {
          onProgress?.(msg.done, msg.total);
        } else if (msg.type === 'done') {
          finished = true;
          window.clearTimeout(timeout);
          worker.onmessage = null;
          resolve();
        } else if (msg.type === 'error') {
          finished = true;
          window.clearTimeout(timeout);
          worker.onmessage = null;
          reject(new Error(msg.error));
        }
      };

      worker.postMessage({ type: 'save', entries }, covers as Transferable[]);
    });
  }

  private async buildSaveEntries(songs: Song[]): Promise<SaveEntry[]> {
    return Promise.all(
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
          file: song.file,
          coverData,
          coverType,
          lyricsRaw: song.lyricsRaw,
          lrcTimings: song.lrcTimings,
          palette: song.palette,
        };
      }),
    );
  }

  private terminateWorker(): void {
    this.cacheWorker?.terminate();
    this.cacheWorker = null;
  }

  private async toStoredSong(song: Song): Promise<StoredSong> {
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
  }

  async loadSongs(
    onProgress?: (done: number, total: number) => void,
    onBatch?: (songs: Song[]) => void,
  ): Promise<Song[]> {
    const db = await openCacheDB();
    try {
      const total = await db.count(STORE_NAME);
      if (total === 0) return [];

      const all: Song[] = [];
      const batch: Song[] = [];
      let done = 0;
      const flush = (): void => {
        if (batch.length === 0) return;
        all.push(...batch);
        onBatch?.(batch);
        done += batch.length;
        onProgress?.(done, total);
        batch.length = 0;
      };

      const tx = db.transaction(STORE_NAME);
      let cursor = await tx.store.openCursor();
      while (cursor) {
        batch.push(this.fromStoredSong(cursor.value));
        if (batch.length >= LOAD_BATCH_SIZE) flush();
        cursor = await cursor.continue();
      }
      flush();
      await tx.done;
      return all;
    } finally {
      db.close();
    }
  }

  private fromStoredSong(s: StoredSong): Song {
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
  }

  async updateSongLyrics(
    id: string,
    lyricsRaw?: string,
    lrcTimings?: { time: number; text: string }[],
  ): Promise<void> {
    const db = await openCacheDB();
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
    const db = await openCacheDB();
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
    const count = await this.getCachedCount();
    return count > 0;
  }

  async clearCache(): Promise<void> {
    const db = await openCacheDB();
    try {
      await db.clear(STORE_NAME);
      this.invalidateCount();
    } finally {
      db.close();
    }
  }

  async getCachedCount(): Promise<number> {
    if (!this.countPromise) {
      this.countPromise = (async () => {
        const db = await openCacheDB();
        try {
          return await db.count(STORE_NAME);
        } finally {
          db.close();
        }
      })();
    }
    return this.countPromise;
  }

  private invalidateCount(): void {
    this.countPromise = null;
  }
}

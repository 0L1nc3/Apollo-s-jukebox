import { Injectable } from '@angular/core';
import { IPersistenceStore } from '../interfaces/persistence-store.interface';
import {
  FOLDER_STORE,
  META_STORE,
  openPersistenceDB,
  SavedFolder,
  SongMeta,
} from './persistence-db';

@Injectable({ providedIn: 'root' })
export class PersistenceService implements IPersistenceStore {
  async saveFolder(folder: SavedFolder): Promise<void> {
    const db = await openPersistenceDB();
    try {
      await db.put(FOLDER_STORE, folder);
    } finally {
      db.close();
    }
  }

  async loadFolder(): Promise<SavedFolder | null> {
    const db = await openPersistenceDB();
    try {
      return (await db.get(FOLDER_STORE, 'default')) ?? null;
    } finally {
      db.close();
    }
  }

  async saveSongMeta(
    id: string,
    meta: Omit<SongMeta, 'id'>,
  ): Promise<void> {
    const db = await openPersistenceDB();
    try {
      await db.put(META_STORE, { ...meta, id } satisfies SongMeta);
    } finally {
      db.close();
    }
  }

  async getSongMetaBulk(ids: string[]): Promise<Map<string, SongMeta>> {
    if (ids.length === 0) return new Map();
    const db = await openPersistenceDB();
    try {
      const all = await db.getAll(META_STORE);
      const wanted = new Set(ids);
      const result = new Map<string, SongMeta>();
      for (const meta of all) {
        if (wanted.has(meta.id)) result.set(meta.id, meta);
      }
      return result;
    } finally {
      db.close();
    }
  }

  async updateSongMeta(
    id: string,
    partial: Partial<SongMeta>,
  ): Promise<void> {
    const db = await openPersistenceDB();
    try {
      const existing = (await db.get(META_STORE, id)) ?? ({ id } as SongMeta);
      await db.put(META_STORE, { ...existing, ...partial, id });
    } finally {
      db.close();
    }
  }

  async getAllSongMetaIds(): Promise<string[]> {
    const db = await openPersistenceDB();
    try {
      const all = await db.getAll(META_STORE);
      return all.map((m) => m.id);
    } finally {
      db.close();
    }
  }

  async deleteSongMetaBulk(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await openPersistenceDB();
    try {
      const tx = db.transaction(META_STORE, 'readwrite');
      await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
    } finally {
      db.close();
    }
  }
}
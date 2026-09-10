import { Injectable } from '@angular/core';
import { Song } from '../models/song.model';
import { CatalogEntry, SavedFolder } from './persistence-db';

export interface HandlePair {
  entry: CatalogEntry;
  fileHandle: FileSystemFileHandle;
}

const AUDIO_RE = /\.(mp3|flac)$/i;

export function isAudioName(name: string): boolean {
  return AUDIO_RE.test(name);
}

export function baseNameOf(name: string): string {
  return name.replace(/\.\w+$/, '');
}

type HandleWithPermission = FileSystemDirectoryHandle & {
  requestPermission?: (options?: { mode?: 'read' }) => Promise<unknown>;
  queryPermission?: (options?: { mode?: 'read' }) => Promise<unknown>;
};

function requestRead(handle: FileSystemDirectoryHandle): void {
  const h = handle as HandleWithPermission;
  h.requestPermission?.({ mode: 'read' });
}

async function readDenied(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const h = handle as HandleWithPermission;
  try {
    const state = h.queryPermission?.({ mode: 'read' });
    if (state === undefined) return false;
    return (await state) === 'denied';
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  async collectFromHandle(
    handle: FileSystemDirectoryHandle,
    catalog: CatalogEntry[] = [],
  ): Promise<HandlePair[]> {
    requestRead(handle);
    return this.walk(handle, '', this.catalogIndex(catalog));
  }

  buildSongsFromHandle(pairs: HandlePair[]): Song[] {
    return pairs.map(({ entry, fileHandle }) =>
      this.toSong(entry, { fileHandle }),
    );
  }

  buildSongsFromFiles(files: File[]): Song[] {
    return files
      .filter((f) => isAudioName(f.name))
      .map((file) => {
        const rel =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
          file.name;
        const entry: CatalogEntry = {
          id: crypto.randomUUID(),
          fileName: file.name,
          relativePath: rel,
          lastModified: file.lastModified || undefined,
        };
        return this.toSong(entry, { file });
      });
  }

  async restoreSongs(folder: SavedFolder): Promise<Song[]> {
    if (folder.handle) {
      try {
        if (await readDenied(folder.handle)) return [];
        const pairs = await this.walk(
          folder.handle,
          '',
          this.catalogIndex(folder.catalog),
        );
        return this.buildSongsFromHandle(pairs);
      } catch {
        return [];
      }
    }
    return folder.catalog.map((entry) => this.toSong(entry, {}));
  }

  private catalogIndex(catalog: CatalogEntry[]): Map<string, CatalogEntry> {
    const index = new Map<string, CatalogEntry>();
    for (const entry of catalog) {
      if (entry.relativePath) index.set(entry.relativePath, entry);
    }
    return index;
  }

  private async walk(
    dir: FileSystemDirectoryHandle,
    prefix: string,
    index: Map<string, CatalogEntry>,
  ): Promise<HandlePair[]> {
    const pairs: HandlePair[] = [];
    for await (const entry of dir.values()) {
      if (entry.kind === 'directory') {
        const next = prefix ? `${prefix}/${entry.name}` : entry.name;
        pairs.push(...(await this.walk(entry as FileSystemDirectoryHandle, next, index)));
      } else if (entry.kind === 'file' && isAudioName(entry.name)) {
        const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
        const existing = index.get(relativePath);
        let lastModified = existing?.lastModified;
        if (lastModified === undefined) {
          try {
            const f = await (entry as FileSystemFileHandle).getFile();
            lastModified = f.lastModified || undefined;
          } catch { /* ignore */ }
        }
        pairs.push({
          entry: {
            id: existing?.id || crypto.randomUUID(),
            fileName: entry.name,
            relativePath,
            lastModified,
          },
          fileHandle: entry as FileSystemFileHandle,
        });
      }
    }
    return pairs;
  }

  private toSong(
    entry: CatalogEntry,
    source: { file?: File; fileHandle?: FileSystemFileHandle },
  ): Song {
    return {
      id: entry.id,
      fileName: entry.fileName,
      relativePath: entry.relativePath,
      lastModified: entry.lastModified,
      file: source.file,
      fileHandle: source.fileHandle,
      processed: false,
      title: baseNameOf(entry.fileName),
    };
  }
}
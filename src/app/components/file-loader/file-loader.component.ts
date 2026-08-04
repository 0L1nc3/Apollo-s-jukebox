import { Component, signal, inject, OnInit } from '@angular/core';
import { Song, LyricLine } from '../../models/song.model';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { IMetadataService } from '../../interfaces/metadata-service.interface';
import { ICacheStore } from '../../interfaces/cache-store.interface';
import { METADATA_SERVICE, SONG_REPOSITORY, CACHE_STORE } from '../../interfaces/tokens';
import { parseLRC } from '../../utils/lrc-utils';
import { extractFromFileName } from '../../utils/filename-parse';

const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'];
const COVER_RANK = ['cover.', 'folder.', 'front.', 'image.'];
const CHUNK_SIZE = 10;
const CONCURRENCY = 4;

type LoadMode = 'replace' | 'refresh';

interface LoadContext {
  getBaseName: (name: string) => string;
  lrcMap: Map<string, string>;
  pickCover: (file: File) => string | undefined;
}

function folderNameOf(file: File): string | undefined {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (!rel) return undefined;
  const parts = rel.split('/');
  return parts.length > 1 ? parts[parts.length - 2] : undefined;
}

@Component({
  selector: 'app-file-loader',
  standalone: true,
  templateUrl: 'file-loader.component.html',
  styleUrls: ['file-loader.component.scss'],
})
export class FileLoaderComponent implements OnInit {
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private cacheStore = inject<ICacheStore>(CACHE_STORE);
  private metadataService = inject<IMetadataService>(METADATA_SERVICE);
  loading = signal(false);
  loadingMsg = signal('Cargando...');
  loadedCount = signal(0);
  cachedCount = signal(0);
  progress = signal<{ done: number; total: number } | null>(null);
  notice = signal('');

  async ngOnInit(): Promise<void> {
    const hasCache = await this.cacheStore.hasCachedSongs();
    if (hasCache) {
      const count = await this.cacheStore.getCachedCount();
      this.cachedCount.set(count);
    }
  }

  pickFolder(): void {
    this.pickDirectory('replace');
  }

  refresh(): void {
    this.pickDirectory('refresh');
  }

  private pickDirectory(mode: LoadMode): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('multiple', '');
    input.setAttribute('accept', '.mp3,.flac,.lrc');
    input.style.display = 'none';
    input.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.files && el.files.length > 0) {
        this.processFiles(Array.from(el.files), mode);
      }
      (el as any).value = '';
    });
    document.body.appendChild(input);
    input.click();
    document.body.removeChild(input);
  }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    const items = e.dataTransfer?.items;
    if (items) {
      for (const item of Array.from(items)) {
        const entry = item.webkitGetAsEntry();
        if (entry?.isDirectory) this.readDirectoryEntry(entry);
      }
    }
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.processFiles(Array.from(input.files), 'replace');
    }
    (input as any).value = '';
  }

  private readDirectoryEntry(entry: any): void {
    const reader = entry.createReader();
    const allEntries: any[] = [];
    const readBatch = () => {
      reader.readEntries((results: any[]) => {
        if (results.length === 0) {
          this.processDirectoryEntries(allEntries);
          return;
        }
        allEntries.push(...results);
        readBatch();
      });
    };
    readBatch();
  }

  private processDirectoryEntries(entries: any[]): void {
    const files: File[] = [];
    const traverse = (list: any[]) => {
      for (const entry of list) {
        if (entry.isFile) {
          const name = entry.name.toLowerCase();
          if (
            name.endsWith('.mp3') ||
            name.endsWith('.flac') ||
            name.endsWith('.lrc') ||
            IMAGE_EXTS.some((ext) => name.endsWith(ext))
          ) {
            entry.file((f: File) => files.push(f));
          }
        } else if (entry.isDirectory) {
          const reader = entry.createReader();
          reader.readEntries((results: any[]) => traverse(results));
        }
      }
    };
    traverse(entries);
    setTimeout(() => this.processFiles(files, 'replace'), 100);
  }

  private async processFiles(files: File[], mode: LoadMode): Promise<void> {
    const audioFiles = files.filter((f) => /\.(mp3|flac)$/i.test(f.name));
    if (audioFiles.length === 0) return;

    if (mode === 'refresh') {
      await this.refreshFolder(files, audioFiles);
      return;
    }

    this.loading.set(true);
    this.loadingMsg.set('Procesando archivos...');
    this.progress.set({ done: 0, total: audioFiles.length });
    this.songRepo.setSongs([]);
    this.notice.set('');

    const context = await this.buildContext(files);
    const allSongs = await this.processAudioChunks(audioFiles, context);

    this.loadingMsg.set('Guardando en caché...');
    await this.cacheStore.saveSongs(allSongs, (done, total) =>
      this.progress.set({ done, total }),
    );

    this.loadedCount.set(allSongs.length);
    this.cachedCount.set(allSongs.length);
    this.loading.set(false);
    this.progress.set(null);
  }

  private async refreshFolder(files: File[], audioFiles: File[]): Promise<void> {
    const fileKey = (f: File) => (f.webkitRelativePath || f.name).toLowerCase();
    const keyMap = await this.cacheStore.getCachedKeys();
    const dirKeys = new Set(audioFiles.map(fileKey));

    const removedIds: string[] = [];
    for (const [key, id] of keyMap) {
      if (!dirKeys.has(key)) removedIds.push(id);
    }
    const newFiles = audioFiles.filter((f) => !keyMap.has(fileKey(f)));

    if (newFiles.length === 0) {
      if (removedIds.length > 0) {
        await this.cacheStore.removeSongs(removedIds);
        this.songRepo.removeSongs(removedIds);
        this.notice.set(
          `Sin canciones nuevas; ${removedIds.length} eliminadas de la caché`,
        );
      } else {
        this.notice.set('Sin canciones nuevas en la carpeta');
      }
      this.cachedCount.set(await this.cacheStore.getCachedCount());
      this.loadedCount.set(this.songRepo.songsValue.length);
      return;
    }

    this.loading.set(true);
    this.loadingMsg.set(`Procesando ${newFiles.length} canciones nuevas...`);
    this.progress.set({ done: 0, total: newFiles.length });
    this.notice.set('');

    const context = await this.buildContext(files);
    const newSongs = await this.processAudioChunks(newFiles, context);

    if (removedIds.length > 0) {
      await this.cacheStore.removeSongs(removedIds);
      this.songRepo.removeSongs(removedIds);
    }

    this.loadingMsg.set('Guardando en caché...');
    await this.cacheStore.appendSongs(newSongs, (done, total) =>
      this.progress.set({ done, total }),
    );

    this.cachedCount.set(await this.cacheStore.getCachedCount());
    this.loadedCount.set(this.songRepo.songsValue.length);
    this.loading.set(false);
    this.progress.set(null);
    this.notice.set(
      `${newSongs.length} canciones añadidas${
        removedIds.length > 0 ? `, ${removedIds.length} eliminadas` : ''
      }`,
    );
  }

  private async buildContext(files: File[]): Promise<LoadContext> {
    const getBaseName = (name: string) =>
      name.replace(/\.\w+$/, '').toLowerCase();

    const imageFiles = files.filter((f) =>
      IMAGE_EXTS.some((ext) => f.name.toLowerCase().endsWith(ext)),
    );
    const coverByDir = new Map<string, File>();
    for (const img of imageFiles) {
      const dir = img.webkitRelativePath
        ? img.webkitRelativePath.replace(/\/[^/]*$/, '')
        : '';
      const existing = coverByDir.get(dir);
      if (!existing) {
        coverByDir.set(dir, img);
        continue;
      }
      const rank = (f: File) =>
        COVER_RANK.findIndex((p) => f.name.toLowerCase().startsWith(p));
      const cur = rank(existing) === -1 ? Infinity : rank(existing);
      const next = rank(img) === -1 ? Infinity : rank(img);
      if (next < cur) coverByDir.set(dir, img);
    }
    const pickCover = (file: File): string | undefined => {
      const dir = file.webkitRelativePath
        ? file.webkitRelativePath.replace(/\/[^/]*$/, '')
        : '';
      const cover = coverByDir.get(dir);
      return cover ? URL.createObjectURL(cover) : undefined;
    };

    const lrcMap = new Map<string, string>();
    for (const lf of files.filter((f) => /\.lrc$/i.test(f.name))) {
      try {
        const text = await lf.text();
        lrcMap.set(getBaseName(lf.name), text);
      } catch {
        /* ignore */
      }
    }

    return { getBaseName, lrcMap, pickCover };
  }

  private async processAudioChunks(
    audioFiles: File[],
    context: LoadContext,
  ): Promise<Song[]> {
    const allSongs: Song[] = [];
    let processed = 0;
    for (let i = 0; i < audioFiles.length; i += CHUNK_SIZE) {
      const chunk = audioFiles.slice(i, i + CHUNK_SIZE);
      const chunkSongs = await this.processChunk(chunk, context);
      allSongs.push(...chunkSongs);
      processed += chunkSongs.length;
      this.progress.set({ done: processed, total: audioFiles.length });
      this.songRepo.addSongs(chunkSongs);
    }
    return allSongs;
  }

  private async processChunk(
    chunk: File[],
    context: LoadContext,
  ): Promise<Song[]> {
    const { lrcMap, getBaseName, pickCover } = context;
    const songs: Song[] = new Array(chunk.length);
    let cursor = 0;
    const worker = async (): Promise<void> => {
      while (cursor < chunk.length) {
        const index = cursor++;
        const file = chunk[index];

        let lyricsRaw: string | undefined;
        let lrcTimings: LyricLine[] | undefined;
        const baseName = getBaseName(file.name);
        if (lrcMap.has(baseName)) {
          lyricsRaw = lrcMap.get(baseName);
          const parsed = parseLRC(lyricsRaw!);
          if (parsed.length > 0) lrcTimings = parsed;
        }

        const meta = await this.metadataService.extractMetadata(file);
        const parsed = extractFromFileName(file.name);
        const albumFolder = folderNameOf(file);

        songs[index] = {
          id: crypto.randomUUID(),
          title: (meta.title || parsed?.title || file.name.replace(/\.(mp3|flac)$/i, '')).replace(/\0/g, ''),
          artist: (meta.artist || parsed?.artist || 'Desconocido').replace(/\0/g, ''),
          album: (meta.album || albumFolder || 'Desconocido').replace(/\0/g, ''),
          year: meta.year || 0,
          genre: (meta.genre || 'Desconocido').replace(/\0/g, ''),
          duration: meta.duration || 0,
          file,
          url: URL.createObjectURL(file),
          coverUrl: meta.coverUrl || pickCover(file),
          lyricsRaw,
          lrcTimings,
        };
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, chunk.length) }, () =>
        worker(),
      ),
    );
    return songs;
  }
}

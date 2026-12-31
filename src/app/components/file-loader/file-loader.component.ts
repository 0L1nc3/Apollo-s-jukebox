import { Component, input, signal, inject, OnInit, Output, EventEmitter } from '@angular/core';
import { ISongRepository } from '../../interfaces/song-repository.interface';
import { IPersistenceStore } from '../../interfaces/persistence-store.interface';
import { IUiI18nService } from '../../i18n/i18n.interface';
import { PERSISTENCE_STORE, SONG_REPOSITORY, UI_I18N } from '../../interfaces/tokens';
import { CatalogService } from '../../services/catalog.service';
import { MetadataCacheService } from '../../services/metadata-cache.service';
import { SavedFolder } from '../../services/persistence-db';
import { Song } from '../../models/song.model';

@Component({
  selector: 'app-file-loader',
  standalone: true,
  templateUrl: 'file-loader.component.html',
  styleUrls: ['file-loader.component.scss'],
  host: { '[class.compact]': 'compact()' },
})
export class FileLoaderComponent implements OnInit {
  readonly compact = input(false);

  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private persistence = inject<IPersistenceStore>(PERSISTENCE_STORE);
  protected i18n = inject<IUiI18nService>(UI_I18N);
  private catalog = inject(CatalogService);
  private metaCache = inject(MetadataCacheService);

  @Output() readonly folderApplied = new EventEmitter<number>();

  loading = signal(false);
  loadedCount = signal(0);
  notice = signal('');
  savedFolderName = signal<string | null>(null);
  noCompatibleAudio = signal(false);

  async ngOnInit(): Promise<void> {
    const folder = await this.persistence.loadFolder();
    if (folder) {
      this.savedFolderName.set(folder.name || null);
      if (folder.catalog.length > 0) {
        this.loadedCount.set(folder.catalog.length);
      } else {
        this.noCompatibleAudio.set(true);
      }
    }
  }

  pickFolder(): void {
    void this.loadFolder();
  }

  async refresh(): Promise<void> {
    const folder = await this.persistence.loadFolder();
    if (!folder) {
      await this.loadFolder();
      return;
    }
    if (folder.handle) {
      (folder.handle as any)?.requestPermission?.({ mode: 'readwrite' });
      const pairs = await this.catalog.collectFromHandle(
        folder.handle,
        folder.catalog,
      );
      const songs = this.catalog.buildSongsFromHandle(pairs);
      const next: SavedFolder = {
        ...folder,
        catalog: pairs.map((p) => p.entry),
      };
      await this.apply(songs, next);
      await this.cleanOrphanMeta(next);
      return;
    }
    this.notice.set(this.i18n.t('fileloader.refreshNeedsFolder'));
  }

  private async loadFolder(): Promise<void> {
    const picker = (
      window as unknown as {
        showDirectoryPicker?: (options?: {
          mode?: 'readwrite';
        }) => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker;
    if (typeof picker === 'function') {
      try {
        this.loading.set(true);
        const handle = await picker({ mode: 'readwrite' });
        (handle as any)?.requestPermission?.({ mode: 'readwrite' });
        const pairs = await this.catalog.collectFromHandle(handle);
        const songs = this.catalog.buildSongsFromHandle(pairs);
        await this.apply(songs, {
          id: 'default',
          name: handle.name,
          handle,
          catalog: pairs.map((p) => p.entry),
        });
        return;
      } catch (err) {
        if ((err as DOMException)?.name !== 'AbortError') {
          this.fallbackPicker();
        }
      } finally {
        this.loading.set(false);
      }
      return;
    }
    this.fallbackPicker();
  }

  private fallbackPicker(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('multiple', '');
    input.setAttribute('accept', '.mp3,.flac');
    input.style.display = 'none';
    input.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.files && el.files.length > 0) {
        const files = Array.from(el.files);
        const songs = this.catalog.buildSongsFromFiles(files);
        const name = this.folderNameFromFiles(files);
        void this.apply(
          songs,
          this.songsToFolder(songs, name),
        );
      }
      (el as any).value = '';
    });
    document.body.appendChild(input);
    input.click();
    document.body.removeChild(input);
  }

  private folderNameFromFiles(files: File[]): string | undefined {
    for (const f of files) {
      const p = (f as File & { webkitRelativePath?: string }).webkitRelativePath;
      if (p && p.includes('/')) return p.split('/')[0];
    }
    return undefined;
  }

  private songsToFolder(songs: Song[], name?: string): SavedFolder {
    return {
      id: 'default',
      name: name,
      catalog: songs.map((s) => ({
        id: s.id,
        fileName: s.fileName,
        relativePath: s.relativePath,
      })),
    };
  }

  private async apply(songs: Song[], folder: SavedFolder): Promise<void> {
    await this.persistence.saveFolder(folder);
    const hydrated = await this.metaCache.hydrateSongs(songs);
    this.songRepo.setSongs(hydrated);
    this.loadedCount.set(songs.length);
    this.savedFolderName.set(folder.name ?? null);
    this.noCompatibleAudio.set(songs.length === 0);
    this.notice.set('');
    this.folderApplied.emit(songs.length);
  }

  private async cleanOrphanMeta(folder: SavedFolder): Promise<void> {
    const currentIds = new Set(folder.catalog.map((e) => e.id));
    const allMetaIds = await this.persistence.getAllSongMetaIds();
    const orphanIds = allMetaIds.filter((id) => !currentIds.has(id));
    if (orphanIds.length > 0) {
      await this.persistence.deleteSongMetaBulk(orphanIds);
    }
  }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    void (async () => {
      const items = e.dataTransfer?.items;
      if (!items) return;
      const files: File[] = [];
      const queue: any[] = [];
      for (const item of Array.from(items)) {
        const entry = item.webkitGetAsEntry?.();
        if (entry?.isDirectory) {
          queue.push(entry);
        } else if (entry?.isFile) {
          queue.push(entry);
        }
      }
      while (queue.length > 0) {
        const entry = queue.shift()!;
        if (entry.isDirectory) {
          const reader = entry.createReader();
          await new Promise<void>((resolve) => {
            const readBatch = (): void => {
              reader.readEntries((results: any[]) => {
                if (results.length === 0) resolve();
                else {
                  queue.push(...results);
                  readBatch();
                }
              });
            };
            readBatch();
          });
        } else if (entry.isFile) {
          files.push(
            await new Promise<File>((resolve) => entry.file(resolve)),
          );
        }
      }
      const songs = this.catalog.buildSongsFromFiles(files);
      await this.apply(
        songs,
        this.songsToFolder(songs, this.folderNameFromFiles(files)),
      );
    })();
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;
    const files = Array.from(input.files);
    const songs = this.catalog.buildSongsFromFiles(files);
    void this.apply(
      songs,
      this.songsToFolder(songs, this.folderNameFromFiles(files)),
    );
    (input as any).value = '';
  }
}
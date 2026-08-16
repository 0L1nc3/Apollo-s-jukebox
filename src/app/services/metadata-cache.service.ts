import { Injectable, OnDestroy, inject } from '@angular/core';
import { Subscription, debounceTime } from 'rxjs';
import { ISongRepository } from '../interfaces/song-repository.interface';
import { IMetadataService } from '../interfaces/metadata-service.interface';
import { IPersistenceStore } from '../interfaces/persistence-store.interface';
import { IColorPaletteService } from '../interfaces/color-palette.interface';
import { IBackgroundService } from '../interfaces/background.interface';
import { MetadataResult } from '../interfaces/metadata-extractor.interface';
import {
  SONG_REPOSITORY,
  METADATA_SERVICE,
  PERSISTENCE_STORE,
  COLOR_PALETTE_SERVICE,
  BACKGROUND_SERVICE,
} from '../interfaces/tokens';
import { Song, LyricLine, ThemeName } from '../models/song.model';
import { SongMeta } from './persistence-db';
import { readImageFile } from '../utils/image.util';
import { extractFromFileName } from '../utils/filename-parse';

const IDLE_DELAY = 120;
const MIN_DEBOUNCE_MS = 800;

@Injectable({ providedIn: 'root' })
export class MetadataCacheService implements OnDestroy {
  private songRepo = inject<ISongRepository>(SONG_REPOSITORY);
  private persistence = inject<IPersistenceStore>(PERSISTENCE_STORE);
  private metadata = inject<IMetadataService>(METADATA_SERVICE);
  private colorPalette = inject<IColorPaletteService>(COLOR_PALETTE_SERVICE);
  private background = inject<IBackgroundService>(BACKGROUND_SERVICE);

  private songs$ = this.songRepo.songs$;
  private subscription: Subscription | null = null;
  private running = false;

  constructor() {
    this.subscription = this.songs$
      .pipe(debounceTime(MIN_DEBOUNCE_MS))
      .subscribe(() => this.ensureLazyProcessor());
  }

  async hydrateSongs(songs: Song[]): Promise<Song[]> {
    if (songs.length === 0) return songs;
    const ids = songs.map((s) => s.id);
    const metas = await this.persistence.getSongMetaBulk(ids);
    if (metas.size === 0) return songs;
    return songs.map((song) => {
      const meta = metas.get(song.id);
      return meta ? this.applyMetaToSong(song, meta) : song;
    });
  }

  private applyMetaToSong(song: Song, meta: SongMeta): Song {
    const copy: Song = { ...song };
    if (meta.title) copy.title = meta.title;
    if (meta.artist) copy.artist = meta.artist;
    if (meta.album) copy.album = meta.album;
    if (meta.genre) copy.genre = meta.genre;
    if (meta.year) copy.year = meta.year;
    if (meta.duration) copy.duration = meta.duration;
    if (meta.coverData && !copy.coverUrl) {
      try {
        copy.coverUrl = URL.createObjectURL(
          new Blob([meta.coverData], { type: meta.coverType || 'image/jpeg' }),
        );
      } catch {
      }
    }
    if (meta.lyricsRaw) copy.lyricsRaw = meta.lyricsRaw;
    if (meta.lrcTimings) copy.lrcTimings = meta.lrcTimings;
    if (meta.embeddedLyrics) copy.embeddedLyrics = meta.embeddedLyrics;
    if (meta.palette) copy.palette = meta.palette;
    copy.processed = true;
    return copy;
  }

  private ensureLazyProcessor(): void {
    const songs = this.songRepo.songsValue;
    if (songs.length > 0 && !this.running) {
      this.running = true;
      void this.processAllPending();
    }
  }

  private async processAllPending(): Promise<void> {
    try {
      const snapshot = this.songRepo.songsValue.filter((s) => !s.processed);
      for (const song of snapshot) {
        if (this.songRepo.songsValue.find((p) => p.id === song.id)?.processed) {
          continue;
        }
        await this.yieldIdle();
        await this.processSong(song);
      }
    } finally {
      this.running = false;
    }
  }

  private async processSong(song: Song): Promise<void> {
    try {
      const file = await this.resolveFile(song);
      if (!file) {
        this.applyFileNameFallback(song);
        song.processed = true;
        this.songRepo.updateSong(song);
        return;
      }
      const meta = await this.metadata.extractMetadata(file);
      this.applyMetadataToSong(song, meta);
      if (hasData(meta)) {
        await this.persistSong(song, meta);
      }
      this.applyFileNameFallback(song);
      song.processed = true;
      this.songRepo.updateSong(song);
    } catch {
      this.applyFileNameFallback(song);
      song.processed = true;
      this.songRepo.updateSong(song);
    } finally {
      if (!song.processed) {
        song.processed = true;
        this.songRepo.updateSong(song);
      }
    }
  }

  /**
   * Derives artist/title from the file name (Author - Title) when the audio
   * tags could not supply an artist. Metadata that already provides an artist
   * is trusted as-is; files with no parseable " - " keep their base name.
   */
  private applyFileNameFallback(song: Song): void {
    if (song.artist) return;
    const parsed = extractFromFileName(song.fileName);
    if (!parsed) return;
    song.artist = parsed.artist;
    song.title = parsed.title;
  }

  private applyMetadataToSong(song: Song, meta: MetadataResult): void {
    if (meta.title) song.title = meta.title;
    if (meta.artist) song.artist = meta.artist;
    if (meta.album) song.album = meta.album;
    if (meta.genre) song.genre = meta.genre;
    if (meta.year) song.year = meta.year;
    if (meta.duration) song.duration = meta.duration;
    if (meta.coverUrl && !song.coverUrl) {
      song.coverUrl = meta.coverUrl;
    }
  }

  /**
   * Re-extracts the cover of an already processed song on demand.
   * Returns the updated song (same object mutated) or null when there is
   * nothing to re-extract or the file is unreachable.
   */
  async refreshCover(song: Song): Promise<Song | null> {
    if (this.coverBusy.has(song.id)) return null;
    const file = await this.resolveFile(song);
    if (!file) return null;
    this.coverBusy.add(song.id);
    try {
      const meta = await this.metadata.extractMetadata(file);
      if (!meta.coverUrl && !meta.coverData) return null;
      let coverUrl = meta.coverUrl;
      if (!coverUrl && meta.coverData) {
        try {
          coverUrl = URL.createObjectURL(
            new Blob([meta.coverData], { type: meta.coverFormat || 'image/jpeg' }),
          );
        } catch {
          return null;
        }
      }
      if (!coverUrl) return null;
      if (song.coverUrl && song.coverUrl !== coverUrl) {
        URL.revokeObjectURL(song.coverUrl);
      }
      song.coverUrl = coverUrl;
      this.songRepo.updateSong(song);
      await this.persistence.updateSongMeta(song.id, {
        coverData: meta.coverData,
        coverType: meta.coverFormat,
      });
      return song;
    } catch {
      return null;
    } finally {
      this.coverBusy.delete(song.id);
    }
  }

  /**
   * Stores a user-provided cover for a song that has no embedded artwork.
   * Persists the image bytes in the song metadata store and updates the live
   * song so the UI reflects it immediately. When the dynamic theme is active,
   * the color palette is recomputed from the new cover.
   */
  async setCustomCover(song: Song, file: File): Promise<void> {
    const { data, mime } = await readImageFile(file);
    if (song.coverUrl && song.coverUrl.startsWith('blob:')) {
      URL.revokeObjectURL(song.coverUrl);
    }
    song.coverUrl = URL.createObjectURL(new Blob([data], { type: mime }));
    song.processed = true;
    this.songRepo.updateSong(song);
    await this.persistence.updateSongMeta(song.id, {
      coverData: data,
      coverType: mime,
    });
    const theme = (document.documentElement.getAttribute('data-theme') as ThemeName) || 'dark';
    if (theme === 'dynamic') {
      try {
        const palette = await this.colorPalette.loadFromUrl(song.coverUrl);
        this.colorPalette.apply(palette);
        this.background.apply('dynamic');
        await this.persistence.updateSongMeta(song.id, { palette });
      } catch {
        /* keep the previous palette */
      }
    }
  }

  private readonly coverBusy = new Set<string>();

  private async persistSong(song: Song, meta: MetadataResult): Promise<void> {
    try {
      await this.persistence.saveSongMeta(song.id, {
        title: song.title,
        artist: song.artist,
        album: song.album,
        genre: song.genre,
        year: song.year,
        duration: song.duration,
        coverData: meta.coverData,
        coverType: meta.coverFormat,
        lyricsRaw: song.lyricsRaw,
        lrcTimings: song.lrcTimings as LyricLine[] | undefined,
        embeddedLyrics: song.embeddedLyrics,
        palette: song.palette,
      });
    } catch {
      /* best-effort */
    }
  }

  private async resolveFile(song: Song): Promise<File | null> {
    if (song.file) return song.file;
    if (song.fileHandle) {
      try {
        return await song.fileHandle.getFile();
      } catch {
        return null;
      }
    }
    return null;
  }

  private yieldIdle(): Promise<void> {
    return new Promise((resolve) => {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(() => resolve(), { timeout: IDLE_DELAY * 2 });
      } else {
        setTimeout(resolve, IDLE_DELAY);
      }
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }
}

function hasData(meta: MetadataResult): boolean {
  return !!(
    meta.title ||
    meta.artist ||
    meta.album ||
    meta.year ||
    meta.genre ||
    meta.duration ||
    meta.coverUrl
  );
}
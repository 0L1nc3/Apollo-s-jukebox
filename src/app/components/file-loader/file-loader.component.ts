import { Component, signal, inject, OnInit } from '@angular/core';
import { Song, LyricLine } from '../../models/song.model';
import { SongService } from '../../services/song.service';
import { CacheService } from '../../services/cache.service';
import * as mmb from 'music-metadata-browser';
import { parseFlacBuffer } from '../../services/flac-parser';

function parseLRC(content: string): LyricLine[] {
  const lines = content.split('\n');
  const result: LyricLine[] = [];
  const regex = /\[(\d{2}):(\d{2})[.:](\d{2,3})\](.*)/;
  for (const line of lines) {
    const m = line.match(regex);
    if (m) {
      const min = parseInt(m[1]);
      const sec = parseInt(m[2]);
      const frac = parseInt(m[3].padEnd(3, '0').substring(0, 3));
      const time = min * 60 + sec + frac / 1000;
      const text = m[4].trim();
      if (text) result.push({ time, text });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

@Component({
  selector: 'app-file-loader',
  standalone: true,
  templateUrl: 'file-loader.component.html',
  styleUrls: ['file-loader.component.scss'],
})
export class FileLoaderComponent implements OnInit {
  private songService = inject(SongService);
  private cacheService = inject(CacheService);
  loading = signal(false);
  loadingMsg = signal('Cargando...');
  loadedCount = signal(0);
  cachedCount = signal(0);

  async ngOnInit(): Promise<void> {
    const hasCache = await this.cacheService.hasCachedSongs();
    if (hasCache) {
      const count = await this.cacheService.getCachedCount();
      this.cachedCount.set(count);
    }
  }

  pickFolder(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('multiple', '');
    input.setAttribute('accept', '.mp3,.flac,.lrc');
    input.style.display = 'none';
    input.addEventListener('change', (e) => this.onFilesSelected(e));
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
      this.processFiles(Array.from(input.files));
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
            name.endsWith('.lrc')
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
    setTimeout(() => this.processFiles(files), 100);
  }

  private async processFiles(files: File[]): Promise<void> {
    const audioFiles = files.filter((f) => /\.(mp3|flac)$/i.test(f.name));
    const lrcFiles = files.filter((f) => /\.lrc$/i.test(f.name));
    if (audioFiles.length === 0) return;

    this.loading.set(true);
    this.loadingMsg.set('Procesando archivos...');
    const songs: Song[] = [];

    const getBaseName = (name: string) =>
      name.replace(/\.\w+$/, '').toLowerCase();

    const lrcMap = new Map<string, string>();
    for (const lf of lrcFiles) {
      try {
        const text = await lf.text();
        lrcMap.set(getBaseName(lf.name), text);
      } catch {
        /* ignore */
      }
    }

    for (const file of audioFiles) {
      let lyricsRaw: string | undefined;
      let lrcTimings: LyricLine[] | undefined;
      const baseName = getBaseName(file.name);
      if (lrcMap.has(baseName)) {
        lyricsRaw = lrcMap.get(baseName);
        const parsed = parseLRC(lyricsRaw!);
        if (parsed.length > 0) lrcTimings = parsed;
      }

      let title = file.name.replace(/\.(mp3|flac)$/i, '');
      let artist = 'Desconocido';
      let album = 'Desconocido';
      let year = 0;
      let genre = 'Desconocido';
      let duration = 0;

      try {
        if (/\.flac$/i.test(file.name)) {
          const chunk = file.slice(0, 200 * 1024);
          const buf = await chunk.arrayBuffer();
          const flac = parseFlacBuffer(buf);
          if (flac) {
            if (flac.title) title = flac.title;
            if (flac.artist) artist = flac.artist;
            if (flac.album) album = flac.album;
            if (flac.year) year = flac.year;
            if (flac.genre) genre = flac.genre;
            if (flac.duration) duration = flac.duration;
          } else {
            throw new Error('FLAC parser returned null');
          }
        } else {
          const chunk = file.slice(0, 5 * 1024 * 1024);
          const buf = await chunk.arrayBuffer();
          const mm = await mmb.parseBuffer(
            new Uint8Array(buf),
            { path: file.name },
            { duration: true, skipCovers: true },
          );
          const c = mm.common;
          if (c.title) title = c.title;
          if (c.artist || c.albumartist) artist = c.artist || c.albumartist!;
          if (c.album) album = c.album;
          if (c.year) year = c.year;
          if (c.genre && c.genre.length > 0) genre = c.genre[0];
          if (mm.format.duration) duration = mm.format.duration;
        }
      } catch {
        try {
          const mm = await mmb.parseBlob(file, {
            duration: true,
            skipCovers: true,
          });
          const c = mm.common;
          if (c.title) title = c.title;
          if (c.artist || c.albumartist) artist = c.artist || c.albumartist!;
          if (c.album) album = c.album;
          if (c.year) year = c.year;
          if (c.genre && c.genre.length > 0) genre = c.genre[0];
          if (mm.format.duration) duration = mm.format.duration;
        } catch {}
      }

      let coverUrl: string | undefined;
      try {
        const fullBuf = await file.arrayBuffer();
        const mmPic = await mmb.parseBuffer(
          new Uint8Array(fullBuf),
          { path: file.name },
          { skipCovers: false },
        );
        if (mmPic.common.picture?.length) {
          const pic = mmPic.common.picture[0];
          const mime = pic.format?.startsWith('image/')
            ? pic.format
            : 'image/jpeg';
          const bytes = new Uint8Array(pic.data.length);
          bytes.set(pic.data);

          const blob = new Blob([bytes], {
            type: mime,
          });

          coverUrl = URL.createObjectURL(blob);
        }
      } catch {
        try {
          const mmPic = await mmb.parseBlob(file, { skipCovers: false });
          if (mmPic.common.picture?.length) {
            const pic = mmPic.common.picture[0];
            const mime = pic.format?.startsWith('image/')
              ? pic.format
              : 'image/jpeg';
            const bytes = new Uint8Array(pic.data.length);
            bytes.set(pic.data);

            const blob = new Blob([bytes], {
              type: mime,
            });

            coverUrl = URL.createObjectURL(blob);
          }
        } catch {}
      }

      songs.push({
        id: crypto.randomUUID(),
        title: title.replace(/\0/g, ''),
        artist: artist.replace(/\0/g, ''),
        album: album.replace(/\0/g, ''),
        year,
        genre: genre.replace(/\0/g, ''),
        duration,
        file,
        url: URL.createObjectURL(file),
        coverUrl,
        lyricsRaw,
        lrcTimings,
      });
    }

    this.loadingMsg.set('Guardando en caché...');
    await this.cacheService.saveSongs(songs);

    this.songService.setSongs(songs);
    this.loadedCount.set(songs.length);
    this.cachedCount.set(songs.length);
    this.loading.set(false);
  }
}

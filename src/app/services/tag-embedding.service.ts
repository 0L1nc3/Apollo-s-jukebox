import { Injectable } from '@angular/core';
import { Song } from '../models/song.model';
import { serializeLRC } from '../utils/lrc-utils';
import type { TagLib, AudioFile, Picture } from 'taglib-wasm';

type TagLibModule = typeof import('taglib-wasm');

export type EmbedStatus = 'written' | 'downloaded' | 'skip' | 'error';

export interface EmbedResult {
  status: EmbedStatus;
  code?: 'no-file' | 'no-lyrics' | 'format' | 'unknown';
}

@Injectable({ providedIn: 'root' })
export class TagEmbeddingService {
  private libPromise: Promise<TagLib> | null = null;
  private taglibModule: TagLibModule | null = null;

  /** Lazily loads the WASM TagLib module (kept out of the initial bundle). */
  private lib(): Promise<TagLib> {
    if (!this.libPromise) {
      this.libPromise = this.loadLib().catch((err) => {
        this.libPromise = null;
        throw err;
      });
    }
    return this.libPromise;
  }

  private async loadLib(): Promise<TagLib> {
    const wasmHref = new URL('taglib-web.wasm', document.baseURI).href;
    const res = await fetch(wasmHref);
    if (!res.ok) {
      throw new Error(`taglib wasm fetch failed: ${res.status}`);
    }
    const wasmBinary = new Uint8Array(await res.arrayBuffer());
    const m = await import(/* webpackIgnore: true */ 'taglib-wasm');
    this.taglibModule = m;
    return m.TagLib.initialize({ wasmBinary });
  }

  private async getBytes(song: Song): Promise<Uint8Array | null> {
    if (song.file) {
      return new Uint8Array(await song.file.arrayBuffer());
    }
    if (song.fileHandle) {
      try {
        const file = await song.fileHandle.getFile();
        return new Uint8Array(await file.arrayBuffer());
      } catch {
        return null;
      }
    }
    return null;
  }

  private lyricsToEmbed(song: Song): string | null {
    if (song.lrcTimings && song.lrcTimings.length > 0) {
      return serializeLRC(song.lrcTimings);
    }
    if (song.lyricsRaw && song.lyricsRaw.trim().length > 0) {
      return song.lyricsRaw;
    }
    return null;
  }

  async embedCover(
    song: Song,
    image: { data: Uint8Array; mime: string },
    canWriteDisk: boolean,
  ): Promise<EmbedResult> {
    const bytes = await this.getBytes(song);
    if (!bytes) return { status: 'error', code: 'no-file' };
    try {
      const taglib = await this.lib();
      const picture: Picture = {
        type: 'FrontCover',
        mimeType: image.mime,
        data: image.data,
      };
      const modified = await taglib.edit(bytes, (file: AudioFile) => {
        const hasFront = file.getPictures().some((p) => p.type === 'FrontCover');
        if (!hasFront) {
          file.addPicture(picture);
        }
      });
      return this.writeBack(song, modified, canWriteDisk);
    } catch (err) {
      return this.toError(err);
    }
  }

  async embedLyrics(song: Song, canWriteDisk: boolean): Promise<EmbedResult> {
    const text = this.lyricsToEmbed(song);
    if (!text) return { status: 'skip', code: 'no-lyrics' };
    const bytes = await this.getBytes(song);
    if (!bytes) return { status: 'error', code: 'no-file' };
    try {
      const taglib = await this.lib();
      const modified = await taglib.edit(bytes, (file: AudioFile) => {
        file.setLyrics([{ text, language: 'eng' }]);
      });
      return this.writeBack(song, modified, canWriteDisk);
    } catch (err) {
      return this.toError(err);
    }
  }

  private toError(err: unknown): EmbedResult {
    const isFormat = this.taglibModule?.isUnsupportedFormatError?.(err) ?? false;
    return isFormat
      ? { status: 'error', code: 'format' }
      : { status: 'error', code: 'unknown' };
  }

  private async writeBack(
    song: Song,
    bytes: Uint8Array,
    canWriteDisk: boolean,
  ): Promise<EmbedResult> {
    if (canWriteDisk && song.fileHandle) {
      try {
        const writable = await song.fileHandle.createWritable();
        await writable.write(bytes);
        await writable.close();
        song.file = new File([bytes], song.fileName, {
          type: song.file?.type ?? 'audio/mpeg',
        });
        return { status: 'written' };
      } catch {
        /* fall back to a download if writing to disk is not allowed */
      }
    }
    try {
      const blob = new Blob([bytes], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = song.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      song.file = new File([bytes], song.fileName, {
        type: song.file?.type ?? 'audio/mpeg',
      });
      return { status: 'downloaded' };
    } catch {
      return { status: 'error', code: 'unknown' };
    }
  }
}

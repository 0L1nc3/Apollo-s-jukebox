import { Injectable } from '@angular/core';
import { IMetadataExtractor, MetadataResult } from '../../interfaces/metadata-extractor.interface';
import type { IAudioMetadata } from 'music-metadata-browser';
import { importMusicMetadata, MusicMetadataLib } from './metadata-import';

@Injectable()
export class MusicMetadataBrowserExtractor implements IMetadataExtractor {
  loadLib: () => Promise<MusicMetadataLib> = importMusicMetadata;

  canHandle(file: File): boolean {
    return /\.(mp3|flac|ogg|wav|aac|m4a|wma)$/i.test(file.name);
  }

  async extract(file: File): Promise<MetadataResult> {
    try {
      const mmb = await this.loadLib();
      const chunk = file.slice(0, 5 * 1024 * 1024);
      const buf = await chunk.arrayBuffer();
      const mm = await mmb.parseBuffer(
        new Uint8Array(buf),
        { path: file.name },
        { duration: true, skipCovers: true },
      );
      const result = this.mapCommon(mm);
      if (this.hasData(result)) return result;
    } catch {
    }
    try {
      const mmb = await this.loadLib();
      const mm = await mmb.parseBlob(file, { duration: true, skipCovers: true });
      return this.mapCommon(mm);
    } catch {
      return {};
    }
  }

  private hasData(result: MetadataResult): boolean {
    return !!(
      result.title ||
      result.artist ||
      result.album ||
      result.year ||
      result.genre ||
      result.duration
    );
  }

  private mapCommon(mm: IAudioMetadata): MetadataResult {
    const c = mm.common;
    return {
      title: c.title,
      artist: c.artist || c.albumartist || undefined,
      album: c.album,
      year: c.year,
      genre: c.genre?.length ? c.genre[0] : undefined,
      duration: mm.format.duration,
    };
  }
}
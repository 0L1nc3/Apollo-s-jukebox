import { Injectable } from '@angular/core';
import { IMetadataExtractor, MetadataResult } from '../../interfaces/metadata-extractor.interface';
import * as mmb from 'music-metadata-browser';

@Injectable()
export class CoverArtExtractor implements IMetadataExtractor {
  canHandle(file: File): boolean {
    return /\.(mp3|flac|ogg|wav|aac|m4a)$/i.test(file.name);
  }

  async extract(file: File): Promise<MetadataResult> {
    try {
      const fullBuf = await file.arrayBuffer();
      const mm = await mmb.parseBuffer(
        new Uint8Array(fullBuf),
        { path: file.name },
        { skipCovers: false },
      );
      return { coverUrl: this.extractCoverUrl(mm) };
    } catch {
      try {
        const mm = await mmb.parseBlob(file, { skipCovers: false });
        return { coverUrl: this.extractCoverUrl(mm) };
      } catch {
        return {};
      }
    }
  }

  private extractCoverUrl(mm: mmb.IAudioMetadata): string | undefined {
    if (!mm.common.picture?.length) return undefined;
    const pic = mm.common.picture[0];
    const mime = pic.format?.startsWith('image/') ? pic.format : 'image/jpeg';
    const bytes = new Uint8Array(pic.data.length);
    bytes.set(pic.data);
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  }
}

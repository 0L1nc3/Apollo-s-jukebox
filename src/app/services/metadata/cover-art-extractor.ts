import { Injectable } from '@angular/core';
import { IMetadataExtractor, MetadataResult } from '../../interfaces/metadata-extractor.interface';
import { importMusicMetadata, MusicMetadataLib } from './metadata-import';

@Injectable()
export class CoverArtExtractor implements IMetadataExtractor {
  loadLib: () => Promise<MusicMetadataLib> = importMusicMetadata;

  canHandle(file: File): boolean {
    return /\.(mp3|flac|ogg|wav|aac|m4a|wma)$/i.test(file.name);
  }

  async extract(file: File): Promise<MetadataResult> {
    const picture = await this.readPicture(file);
    if (!picture) return {};
    const coverUrl = this.toObjectURL(picture);
    return coverUrl ? { coverUrl } : {};
  }

  private async readPicture(file: File): Promise<Uint8Array | undefined> {
    const attempts: Array<() => Promise<import('music-metadata-browser').IAudioMetadata>> = [
      () => this.parseSlice(file),
      () => this.parseWhole(file),
      () => this.parseBlob(file),
    ];

    for (const attempt of attempts) {
      try {
        const mm = await attempt();
        const pic = mm.common.picture?.[0];
        if (pic && pic.data && pic.data.length > 0) {
          return this.ensureBytes(pic.data);
        }
      } catch {
      }
    }
    return undefined;
  }

  private parseSlice(file: File): Promise<import('music-metadata-browser').IAudioMetadata> {
    const chunk = file.slice(0, Math.min(file.size, 5 * 1024 * 1024));
    return chunk
      .arrayBuffer()
      .then(async (buf) =>
        (await this.loadLib()).parseBuffer(new Uint8Array(buf), { path: file.name }),
      );
  }

  private parseWhole(file: File): Promise<import('music-metadata-browser').IAudioMetadata> {
    return file.arrayBuffer().then(async (buf) =>
      (await this.loadLib()).parseBuffer(new Uint8Array(buf), { path: file.name }),
    );
  }

  private parseBlob(file: File): Promise<import('music-metadata-browser').IAudioMetadata> {
    return this.loadLib().then((mmb) => mmb.parseBlob(file));
  }

  private ensureBytes(data: Uint8Array | ArrayBuffer): Uint8Array {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    return new Uint8Array(data);
  }

  private toObjectURL(bytes: Uint8Array): string | undefined {
    try {
      return URL.createObjectURL(new Blob([bytes]));
    } catch {
      return undefined;
    }
  }
}
import { IMetadataExtractor, MetadataResult } from '../../interfaces/metadata-extractor.interface';
import { FlacPicture, parseFlacBuffer } from '../flac-parser';

export class FlacMetadataExtractor implements IMetadataExtractor {
  canHandle(file: File): boolean {
    return /\.flac$/i.test(file.name);
  }

  async extract(file: File): Promise<MetadataResult> {
    const sliceSize = Math.min(file.size, 5 * 1024 * 1024);
    let tags = parseFlacBuffer(await file.slice(0, sliceSize).arrayBuffer());
    if (!tags?.picture && file.size > sliceSize) {
      tags = parseFlacBuffer(await file.arrayBuffer());
    }
    if (!tags) return {};
    const result: MetadataResult = {
      title: tags.title,
      artist: tags.artist,
      album: tags.album,
      year: tags.year,
      genre: tags.genre,
      duration: tags.duration,
    };
    const coverUrl = this.pictureToUrl(tags.picture);
    if (coverUrl) result.coverUrl = coverUrl;
    return result;
  }

  private pictureToUrl(picture?: FlacPicture): string | undefined {
    if (!picture || picture.data.length === 0) return undefined;
    try {
      const type = picture.mime || 'image/jpeg';
      return URL.createObjectURL(new Blob([picture.data], { type }));
    } catch {
      return undefined;
    }
  }
}

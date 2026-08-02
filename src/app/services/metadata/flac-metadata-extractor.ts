import { IMetadataExtractor, MetadataResult } from '../../interfaces/metadata-extractor.interface';
import { parseFlacBuffer } from '../flac-parser';

export class FlacMetadataExtractor implements IMetadataExtractor {
  canHandle(file: File): boolean {
    return /\.flac$/i.test(file.name);
  }

  async extract(file: File): Promise<MetadataResult> {
    const chunk = file.slice(0, 200 * 1024);
    const buf = await chunk.arrayBuffer();
    const tags = parseFlacBuffer(buf);
    if (!tags) return {};
    return {
      title: tags.title,
      artist: tags.artist,
      album: tags.album,
      year: tags.year,
      genre: tags.genre,
      duration: tags.duration,
    };
  }
}

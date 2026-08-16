import { LyricLine } from '../models/song.model';
import { importMusicMetadata } from '../services/metadata/metadata-import';
import { parseLRC } from '../utils/lrc-utils';

export interface EmbeddedLyrics {
  raw: string;
  timings: LyricLine[];
}

export async function readEmbeddedLyrics(file: Blob): Promise<EmbeddedLyrics | null> {
  try {
    const mmb = await importMusicMetadata();
    const meta = await mmb.parseBlob(file);
    const lyrics = meta.common?.lyrics;
    if (!lyrics || lyrics.length === 0) return null;
    const raw = lyrics.join('\n');
    return { raw, timings: parseLRC(raw) };
  } catch {
    return null;
  }
}

import { LyricLine } from '../models/song.model';
import { LyricsResult, LyricsQuery } from './lyrics-provider.interface';

export interface ILyricsService {
  parseLRC(content: string): LyricLine[];
  searchLyricsOnline(query: LyricsQuery): Promise<LyricsResult | null>;
}

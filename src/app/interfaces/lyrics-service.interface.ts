import { LyricLine } from '../models/song.model';
import { LyricsOption, LyricsResult, LyricsQuery } from './lyrics-provider.interface';

export interface ILyricsService {
  parseLRC(content: string): LyricLine[];
  searchLyricsOnline(query: LyricsQuery): Promise<LyricsResult | null>;
  searchLyricsCandidates(query: LyricsQuery): Promise<LyricsOption[]>;
}
import { LyricLine } from '../models/song.model';
import { LyricsResult } from './lyrics-provider.interface';

export interface ILyricsService {
  parseLRC(content: string): LyricLine[];
  searchLyricsOnline(artist: string, title: string, album?: string): Promise<LyricsResult | null>;
}

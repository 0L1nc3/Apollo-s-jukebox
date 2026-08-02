import { LyricLine } from '../models/song.model';

export interface LyricsResult {
  raw: string;
  timings: LyricLine[];
  source: string;
}

export interface ILyricsProvider {
  fetchLyrics(artist: string, title: string, album?: string): Promise<LyricsResult | null>;
}

import { LyricLine, LanguageCode, LyricsMode } from '../models/song.model';

export interface LyricsResult {
  raw: string;
  timings: LyricLine[];
  source: string;
}

export interface LyricsQuery {
  artist: string;
  title: string;
  album?: string;
  lang?: LanguageCode;
  duration?: number;
  fileName?: string;
  mode: LyricsMode;
}

export interface ILyricsProvider {
  fetchLyrics(query: LyricsQuery): Promise<LyricsResult | null>;
  fetchCandidates(query: LyricsQuery): Promise<LyricsOption[]>;
}

export interface LyricsOption {
  result: LyricsResult;
  artist?: string;
  title?: string;
  album?: string;
  duration?: number;
  synced: boolean;
  preview: string;
}

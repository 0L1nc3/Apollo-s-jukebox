import { ColorPalette } from '../interfaces/color-palette.interface';

export interface LyricLine {
  time: number;
  text: string;
}

export interface Song {
  id: string;
  fileName: string;
  relativePath?: string;
  file?: File;
  fileHandle?: FileSystemFileHandle;
  processed: boolean;
  title?: string;
  artist?: string;
  album?: string;
  trackNumber?: number;
  year?: number;
  genre?: string;
  duration?: number;
  lastModified?: number;
  url?: string;
  coverUrl?: string;
  palette?: ColorPalette;
  lyricsRaw?: string;
  lrcTimings?: LyricLine[];
  embeddedLyrics?: boolean;
}

export type SortField = 'title' | 'artist' | 'album' | 'track' | 'year' | 'genre' | 'duration' | 'lastModified';
export type SortDirection = 'asc' | 'desc';
export type PlayMode = 'sequential' | 'random' | 'loop' | 'loop-one';
export type ThemeName = 'dark' | 'light' | 'dynamic' | 'custom';
export type VizMode = 'bars' | 'line' | 'radial' | 'blocks';
export type LanguageCode = 'en' | 'es' | 'pt' | 'fr' | 'ja' | 'ko';
export type LyricsMode = 'original' | 'translated';
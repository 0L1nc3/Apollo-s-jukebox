import { ColorPalette } from '../interfaces/color-palette.interface';

export interface LyricLine {
  time: number;
  text: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: number;
  genre: string;
  duration: number;
  file: File;
  url: string;
  coverUrl?: string;
  lyricsRaw?: string;
  lrcTimings?: LyricLine[];
  palette?: ColorPalette;
}

export type SortField = 'title' | 'artist' | 'album' | 'year' | 'genre' | 'duration';
export type SortDirection = 'asc' | 'desc';
export type PlayMode = 'sequential' | 'random' | 'loop' | 'loop-one';
export type ThemeName = 'dark' | 'light' | 'dynamic';
export type VizMode = 'bars' | 'line' | 'radial' | 'blocks';
export type LanguageCode = 'en' | 'es' | 'pt' | 'fr' | 'ja' | 'ko';
export type LyricsMode = 'original' | 'translated';

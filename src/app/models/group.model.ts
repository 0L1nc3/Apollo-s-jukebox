import { Song } from './song.model';

export type GroupMode = 'none' | 'album' | 'artist' | 'folder';

export type GroupView = 'list' | 'grid';

export type SongGroupKind = 'album' | 'artist' | 'folder' | 'singles' | 'unknown' | 'all';

export interface SongGroup {
  id: string;
  kind: SongGroupKind;
  title: string;
  subtitle?: string;
  year?: number;
  coverUrl?: string;
  songs: Song[];
}

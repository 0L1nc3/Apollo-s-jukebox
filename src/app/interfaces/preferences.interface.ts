import { PlayMode, SortField, SortDirection, ThemeName } from '../models/song.model';

export interface IPreferencesService {
  loadTheme(): ThemeName | null;
  saveTheme(t: ThemeName): void;
  loadVolume(): number | null;
  saveVolume(v: number): void;
  loadPlayMode(): PlayMode | null;
  savePlayMode(m: PlayMode): void;
  loadSort(): { field: SortField; direction: SortDirection } | null;
  saveSort(field: SortField, direction: SortDirection): void;
  loadSearch(): string;
  saveSearch(s: string): void;
}
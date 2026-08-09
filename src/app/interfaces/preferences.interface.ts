import { LanguageCode, PlayMode, SortField, SortDirection, ThemeName, VizMode } from '../models/song.model';

export interface IPreferencesService {
  loadLanguage(): LanguageCode;
  saveLanguage(lang: LanguageCode): void;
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
  loadVizMode(): VizMode | null;
  saveVizMode(m: VizMode): void;
  loadVizEnabled(): boolean | null;
  saveVizEnabled(active: boolean): void;
}
import { LanguageCode, PlayMode, SortField, SortDirection, ThemeName, VizMode } from '../models/song.model';
import { GroupMode, GroupView } from '../models/group.model';
import { CustomTheme } from '../models/custom-theme.model';
import { BackgroundConfig } from '../models/background.model';
import { PanelLayout } from '../panel-layout.util';

export interface IPreferencesService {
  loadLanguage(): LanguageCode;
  saveLanguage(lang: LanguageCode): void;
  loadTheme(): ThemeName | null;
  saveTheme(t: ThemeName): void;
  loadCustomTheme(): CustomTheme | null;
  saveCustomTheme(theme: CustomTheme): void;
  loadBackgroundConfig(): BackgroundConfig;
  saveBackgroundConfig(config: BackgroundConfig): void;
  loadVolume(): number | null;
  saveVolume(v: number): void;
  loadPlayMode(): PlayMode | null;
  savePlayMode(m: PlayMode): void;
  loadSort(): { field: SortField; direction: SortDirection } | null;
  saveSort(field: SortField, direction: SortDirection): void;
  loadSortColumns(): SortField[];
  saveSortColumns(columns: SortField[]): void;
  loadSearch(): string;
  saveSearch(s: string): void;
  loadGroupMode(): GroupMode | null;
  saveGroupMode(m: GroupMode): void;
  loadGroupView(): GroupView | null;
  saveGroupView(v: GroupView): void;
  loadVizMode(): VizMode | null;
  saveVizMode(m: VizMode): void;
  loadVizEnabled(): boolean | null;
  saveVizEnabled(active: boolean): void;
  loadPanelLayout(): PanelLayout | null;
  savePanelLayout(layout: PanelLayout): void;
  loadCoverPercent(): number | null;
  saveCoverPercent(pct: number): void;
}
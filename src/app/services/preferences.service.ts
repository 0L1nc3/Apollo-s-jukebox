import { Injectable } from '@angular/core';
import {
  LanguageCode,
  PlayMode,
  SortDirection,
  SortField,
  ThemeName,
  VizMode,
} from '../models/song.model';
import { DEFAULT_LANGUAGE, isLanguageCode } from '../models/language.model';
import { CustomTheme, normalizeCustomTheme } from '../models/custom-theme.model';
import {
  BackgroundConfig,
  DEFAULT_BACKGROUND_CONFIG,
  clampBackgroundOpacity,
  isBackgroundImage,
  normalizeBackgroundConfig,
} from '../models/background.model';
import { IPreferencesService } from '../interfaces/preferences.interface';
import { GroupMode, GroupView } from '../models/group.model';
import { PanelLayout, sanitizePanelLayout } from '../panel-layout.util';
import { clampCoverHeight } from '../cover-layout.util';
import { ResumeState, isResumeState } from '../utils/resume.util';

const THEMES: ThemeName[] = ['dark', 'light', 'dynamic'];
const PLAY_MODES: PlayMode[] = ['sequential', 'random', 'loop', 'loop-one'];
const SORT_FIELDS: SortField[] = ['title', 'artist', 'album', 'track', 'year', 'genre', 'duration', 'lastModified'];
const SORT_DIRECTIONS: SortDirection[] = ['asc', 'desc'];
const VIZ_MODES: VizMode[] = ['bars', 'line', 'radial', 'blocks'];
const GROUP_MODES: GroupMode[] = ['none', 'album', 'artist', 'folder'];
const GROUP_VIEWS: GroupView[] = ['list', 'grid'];
const DEFAULT_COLUMNS: SortField[] = ['title', 'artist', 'album'];

const KEYS = {
  language: 'apollo.language',
  theme: 'apollo.theme',
  customTheme: 'apollo.customTheme',
  background: 'apollo.background',
  volume: 'apollo.volume',
  previousVolume: 'apollo.previousVolume',
  mode: 'apollo.playMode',
  sortField: 'apollo.sort.field',
  sortDirection: 'apollo.sort.direction',
  sortColumns: 'apollo.sort.columns',
  search: 'apollo.search',
  groupMode: 'apollo.groupMode',
  groupView: 'apollo.groupView',
  vizMode: 'apollo.vizMode',
  vizEnabled: 'apollo.vizEnabled',
  panelLayout: 'apollo.panelLayout',
  coverPercent: 'apollo.coverPercent',
  resume: 'apollo.resume',
  keepAwake: 'apollo.keepAwake',
} as const;

@Injectable({ providedIn: 'root' })
export class PreferencesService implements IPreferencesService {
  loadLanguage(): LanguageCode {
    const raw = this.safeGet(KEYS.language) as LanguageCode | null;
    return isLanguageCode(raw) ? raw : DEFAULT_LANGUAGE;
  }

  saveLanguage(lang: LanguageCode): void {
    if (isLanguageCode(lang)) this.safeSet(KEYS.language, lang);
  }

  loadTheme(): ThemeName | null {
    const value = this.safeGet(KEYS.theme) as ThemeName | null;
    if (value === 'custom') return 'dark';
    return value && THEMES.includes(value) ? value : null;
  }

  saveTheme(t: ThemeName): void {
    const theme: ThemeName = t === 'custom' ? 'dark' : t;
    if (THEMES.includes(theme)) this.safeSet(KEYS.theme, theme);
  }

  loadCustomTheme(): CustomTheme | null {
    const raw = this.safeGet(KEYS.customTheme);
    if (raw === null) return null;
    try {
      return normalizeCustomTheme(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  saveCustomTheme(theme: CustomTheme): void {
    this.safeSet(KEYS.customTheme, JSON.stringify(theme));
  }

  loadBackgroundConfig(): BackgroundConfig {
    const raw = this.safeGet(KEYS.background);
    if (raw !== null) {
      try {
        return normalizeBackgroundConfig(JSON.parse(raw));
      } catch {
        return this.migrateLegacyBackground();
      }
    }
    return this.migrateLegacyBackground();
  }

  saveBackgroundConfig(config: BackgroundConfig): void {
    this.safeSet(KEYS.background, JSON.stringify(normalizeBackgroundConfig(config)));
  }

  private migrateLegacyBackground(): BackgroundConfig {
    const rawTheme = this.safeGet(KEYS.customTheme);
    if (rawTheme === null) return { ...DEFAULT_BACKGROUND_CONFIG };
    try {
      const parsed = JSON.parse(rawTheme) as Record<string, unknown>;
      const image = parsed['backgroundImage'];
      if (!isBackgroundImage(image)) return { ...DEFAULT_BACKGROUND_CONFIG };
      const config: BackgroundConfig = {
        enabled: true,
        image,
        opacity: clampBackgroundOpacity(parsed['backgroundOpacity']),
      };
      this.saveBackgroundConfig(config);
      delete parsed['backgroundImage'];
      delete parsed['backgroundOpacity'];
      this.safeSet(KEYS.customTheme, JSON.stringify(parsed));
      return config;
    } catch {
      return { ...DEFAULT_BACKGROUND_CONFIG };
    }
  }

  loadVolume(): number | null {
    const raw = this.safeGet(KEYS.volume);
    if (raw === null) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
  }

  saveVolume(v: number): void {
    this.safeSet(KEYS.volume, String(v));
  }

  loadPreviousVolume(): number | null {
    const raw = this.safeGet(KEYS.previousVolume);
    if (raw === null) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v > 0 && v <= 1 ? v : null;
  }

  savePreviousVolume(v: number): void {
    if (Number.isFinite(v) && v > 0 && v <= 1) {
      this.safeSet(KEYS.previousVolume, String(v));
    }
  }

  loadPlayMode(): PlayMode | null {
    const raw = this.safeGet(KEYS.mode) as PlayMode | null;
    return raw && PLAY_MODES.includes(raw) ? raw : null;
  }

  savePlayMode(m: PlayMode): void {
    this.safeSet(KEYS.mode, m);
  }

  loadSort(): { field: SortField; direction: SortDirection } | null {
    const field = this.safeGet(KEYS.sortField) as SortField | null;
    const direction = this.safeGet(KEYS.sortDirection) as SortDirection | null;
    if (!field || !direction) return null;
    if (!SORT_FIELDS.includes(field) || !SORT_DIRECTIONS.includes(direction)) return null;
    return { field, direction };
  }

  saveSort(field: SortField, direction: SortDirection): void {
    this.safeSet(KEYS.sortField, field);
    this.safeSet(KEYS.sortDirection, direction);
  }

  loadSortColumns(): SortField[] {
    const raw = this.safeGet(KEYS.sortColumns);
    if (raw === null) return [...DEFAULT_COLUMNS];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [...DEFAULT_COLUMNS];
      const columns = parsed.filter((c): c is SortField => SORT_FIELDS.includes(c as SortField));
      return columns.length > 0 ? columns : [...DEFAULT_COLUMNS];
    } catch {
      return [...DEFAULT_COLUMNS];
    }
  }

  saveSortColumns(columns: SortField[]): void {
    const valid = columns.filter((c) => SORT_FIELDS.includes(c));
    this.safeSet(KEYS.sortColumns, JSON.stringify(valid));
  }

  loadSearch(): string {
    return this.safeGet(KEYS.search) ?? '';
  }

  saveSearch(s: string): void {
    this.safeSet(KEYS.search, s);
  }

  loadGroupMode(): GroupMode | null {
    const raw = this.safeGet(KEYS.groupMode) as GroupMode | null;
    return raw && GROUP_MODES.includes(raw) ? raw : null;
  }

  saveGroupMode(m: GroupMode): void {
    if (GROUP_MODES.includes(m)) this.safeSet(KEYS.groupMode, m);
  }

  loadGroupView(): GroupView | null {
    const raw = this.safeGet(KEYS.groupView) as GroupView | null;
    return raw && GROUP_VIEWS.includes(raw) ? raw : null;
  }

  saveGroupView(v: GroupView): void {
    if (GROUP_VIEWS.includes(v)) this.safeSet(KEYS.groupView, v);
  }

  loadVizMode(): VizMode | null {
    const raw = this.safeGet(KEYS.vizMode) as VizMode | null;
    return raw && VIZ_MODES.includes(raw) ? raw : null;
  }

  saveVizMode(m: VizMode): void {
    this.safeSet(KEYS.vizMode, m);
  }

  loadVizEnabled(): boolean | null {
    const raw = this.safeGet(KEYS.vizEnabled);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return null;
  }

  saveVizEnabled(active: boolean): void {
    this.safeSet(KEYS.vizEnabled, active ? '1' : '0');
  }

  loadPanelLayout(): PanelLayout | null {
    const raw = this.safeGet(KEYS.panelLayout);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw) as PanelLayout | null;
      const sanitized = sanitizePanelLayout(parsed);
      return JSON.stringify(sanitized) === JSON.stringify(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  savePanelLayout(layout: PanelLayout): void {
    this.safeSet(KEYS.panelLayout, JSON.stringify(sanitizePanelLayout(layout)));
  }

  loadCoverPercent(): number | null {
    const raw = this.safeGet(KEYS.coverPercent);
    if (raw === null) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 25 && v <= 75 ? v : null;
  }

  saveCoverPercent(pct: number): void {
    this.safeSet(KEYS.coverPercent, String(clampCoverHeight(pct)));
  }

  loadResumeState(): ResumeState | null {
    const raw = this.safeGet(KEYS.resume);
    if (raw === null) return null;
    try {
      const parsed = JSON.parse(raw) as unknown;
      return isResumeState(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  saveResumeState(state: ResumeState): void {
    if (isResumeState(state)) {
      this.safeSet(KEYS.resume, JSON.stringify(state));
    }
  }

  clearResumeState(): void {
    this.safeRemove(KEYS.resume);
  }

  loadKeepAwake(): boolean {
    return this.safeGet(KEYS.keepAwake) === '1';
  }

  saveKeepAwake(active: boolean): void {
    this.safeSet(KEYS.keepAwake, active ? '1' : '0');
  }

  private safeGet(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeSet(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
    }
  }

  private safeRemove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
    }
  }
}

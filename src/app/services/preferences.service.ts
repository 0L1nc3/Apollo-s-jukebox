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
import { IPreferencesService } from '../interfaces/preferences.interface';
import { PanelLayout, sanitizePanelLayout } from '../panel-layout.util';
import { clampCoverHeight } from '../cover-layout.util';

const THEMES: ThemeName[] = ['dark', 'light', 'dynamic'];
const PLAY_MODES: PlayMode[] = ['sequential', 'random', 'loop', 'loop-one'];
const SORT_FIELDS: SortField[] = ['title', 'artist', 'album', 'year', 'genre', 'duration'];
const SORT_DIRECTIONS: SortDirection[] = ['asc', 'desc'];
const VIZ_MODES: VizMode[] = ['bars', 'line', 'radial', 'blocks'];

const KEYS = {
  language: 'apollo.language',
  theme: 'apollo.theme',
  volume: 'apollo.volume',
  mode: 'apollo.playMode',
  sortField: 'apollo.sort.field',
  sortDirection: 'apollo.sort.direction',
  search: 'apollo.search',
  vizMode: 'apollo.vizMode',
  vizEnabled: 'apollo.vizEnabled',
  panelLayout: 'apollo.panelLayout',
  coverPercent: 'apollo.coverPercent',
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
    return value && THEMES.includes(value) ? value : null;
  }

  saveTheme(t: ThemeName): void {
    this.safeSet(KEYS.theme, t);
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

  loadSearch(): string {
    return this.safeGet(KEYS.search) ?? '';
  }

  saveSearch(s: string): void {
    this.safeSet(KEYS.search, s);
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
}

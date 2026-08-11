import { CustomTheme } from '../models/custom-theme.model';

export interface ICustomThemeService {
  /** Loads the persisted custom theme sanitized, or the light-based default. */
  loadStored(): CustomTheme;
  /** Persists the theme and applies it immediately. */
  save(theme: CustomTheme): void;
  /** Applies a custom theme to the CSS tokens without persisting (live preview). */
  apply(theme: CustomTheme): void;
  /** Removes all custom theme overrides (tokens and gradient). */
  clear(): void;
  /** Validates and compresses an image into a URL-safe data URL (background). */
  toDataUrl(file: File): Promise<string>;
}
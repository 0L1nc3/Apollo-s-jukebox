import { ColorPalette } from '../interfaces/color-palette.interface';

export type CustomGradientKind =
  | 'solid'
  | 'background-accent'
  | 'background-primary';

export interface CustomTheme {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  gradientKind: CustomGradientKind;
}

export interface CustomThemePreset {
  id: string;
  i18nKey: string;
  theme: CustomTheme;
}

export const CUSTOM_GRADIENT_KINDS: readonly CustomGradientKind[] = [
  'solid',
  'background-accent',
  'background-primary',
];

export const CUSTOM_THEME_COLORS: ReadonlyArray<{ key: keyof CustomTheme; i18nKey: string }> = [
  { key: 'background', i18nKey: 'themeCustom.colorBackground' },
  { key: 'surface', i18nKey: 'themeCustom.colorSurface' },
  { key: 'primary', i18nKey: 'themeCustom.colorBrand' },
  { key: 'accent', i18nKey: 'themeCustom.colorAccent' },
  { key: 'text', i18nKey: 'themeCustom.colorText' },
];

export const CUSTOM_GRADIENTS: ReadonlyArray<{ kind: CustomGradientKind; i18nKey: string }> = [
  { kind: 'solid', i18nKey: 'themeCustom.gradientSolid' },
  { kind: 'background-accent', i18nKey: 'themeCustom.gradientBackgroundAccent' },
  { kind: 'background-primary', i18nKey: 'themeCustom.gradientBackgroundBrand' },
];

export const DEFAULT_CUSTOM_THEME: CustomTheme = {
  primary: '#d6133a',
  accent: '#ff2040',
  background: '#f5f5f7',
  surface: '#ffffff',
  text: '#111111',
  gradientKind: 'solid',
};

export const PRESET_THEMES: CustomThemePreset[] = [
  {
    id: 'sunset',
    i18nKey: 'themeCustom.presetSunset',
    theme: {
      primary: '#ff6b2c',
      accent: '#ff2d78',
      background: '#24181c',
      surface: '#3a2730',
      text: '#ffe9e0',
      gradientKind: 'background-primary',
    },
  },
  {
    id: 'ocean',
    i18nKey: 'themeCustom.presetOcean',
    theme: {
      primary: '#0e7ac4',
      accent: '#34c3e0',
      background: '#0d1b26',
      surface: '#12303f',
      text: '#e9f5fb',
      gradientKind: 'background-accent',
    },
  },
  {
    id: 'forest',
    i18nKey: 'themeCustom.presetForest',
    theme: {
      primary: '#2f9e44',
      accent: '#7bd66f',
      background: '#131b13',
      surface: '#1d2b1f',
      text: '#eef6ea',
      gradientKind: 'solid',
    },
  },
  {
    id: 'candy',
    i18nKey: 'themeCustom.presetCandy',
    theme: {
      primary: '#c026d3',
      accent: '#f472b6',
      background: '#fdf2f8',
      surface: '#ffffff',
      text: '#2b0f24',
      gradientKind: 'background-primary',
    },
  },
  {
    id: 'midnight',
    i18nKey: 'themeCustom.presetMidnight',
    theme: {
      primary: '#7aa2f7',
      accent: '#bb9af7',
      background: '#11151f',
      surface: '#1c2230',
      text: '#dbe4ff',
      gradientKind: 'solid',
    },
  },
];

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

export function hexToRgbString(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '0, 0, 0';
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

export function customThemeToPalette(theme: CustomTheme): ColorPalette {
  return {
    primary: theme.primary,
    accent: theme.accent,
    background: theme.background,
    surface: theme.surface,
    text: theme.text,
    brandRgb: hexToRgbString(theme.primary),
    accentRgb: hexToRgbString(theme.accent),
    bgRgb: hexToRgbString(theme.background),
    textRgb: hexToRgbString(theme.text),
  };
}

export function customThemeBackdrops(theme: CustomTheme): string[] {
  const kind = CUSTOM_GRADIENT_KINDS.includes(theme.gradientKind)
    ? theme.gradientKind
    : DEFAULT_CUSTOM_THEME.gradientKind;
  if (kind === 'solid') return [theme.background];
  const from = theme.background;
  const to = kind === 'background-primary' ? theme.primary : theme.accent;
  return [from, to];
}

export function normalizeCustomTheme(value: unknown): CustomTheme | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const primary = raw['primary'];
  const accent = raw['accent'];
  const background = raw['background'];
  const surface = raw['surface'];
  const text = raw['text'];
  if (
    !isValidHexColor(primary) ||
    !isValidHexColor(accent) ||
    !isValidHexColor(background) ||
    !isValidHexColor(surface) ||
    !isValidHexColor(text)
  ) {
    return null;
  }
  const gradientKind = CUSTOM_GRADIENT_KINDS.includes(raw['gradientKind'] as CustomGradientKind)
    ? (raw['gradientKind'] as CustomGradientKind)
    : DEFAULT_CUSTOM_THEME.gradientKind;
  return {
    primary,
    accent,
    background,
    surface,
    text,
    gradientKind,
  };
}
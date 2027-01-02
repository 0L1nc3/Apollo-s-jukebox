import { Injectable, inject } from '@angular/core';
import { IColorPaletteService } from '../../interfaces/color-palette.interface';
import { IPreferencesService } from '../../interfaces/preferences.interface';
import { ICustomThemeService } from '../../interfaces/custom-theme.interface';
import { COLOR_PALETTE_SERVICE, PREFERENCES_SERVICE } from '../../interfaces/tokens';
import { ColorPalette } from '../../interfaces/color-palette.interface';
import { TEXT_CONTRAST_THRESHOLD, readableTextColor } from '../../utils/contrast.util';
import {
  CustomTheme,
  DEFAULT_CUSTOM_THEME,
  CUSTOM_GRADIENT_KINDS,
  customThemeToPalette,
  customThemeBackdrops,
  hexToRgbString,
} from '../../models/custom-theme.model';

const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const MAX_DIMENSION = 1600;
const MAX_DATA_URL_LENGTH = 2_400_000;
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/jpg'];

type ImageErrorCode = 'invalid-type' | 'too-large' | 'read-failed';

@Injectable()
export class CustomThemeService implements ICustomThemeService {
  private readonly preferences = inject<IPreferencesService>(PREFERENCES_SERVICE);
  private readonly colorPalette = inject<IColorPaletteService>(COLOR_PALETTE_SERVICE);

  loadStored(): CustomTheme {
    return this.preferences.loadCustomTheme() ?? DEFAULT_CUSTOM_THEME;
  }

  save(theme: CustomTheme): void {
    this.preferences.saveCustomTheme(theme);
    this.apply(theme);
  }

  apply(theme: CustomTheme): void {
    const palette = this.contrastCorrectedPalette(theme);
    this.colorPalette.apply(palette);
    const root = document.documentElement.style;

    const backgroundCss = this.backgroundCss(theme);
    for (const token of this.bgTokens) {
      root.setProperty(token, backgroundCss);
    }

    for (const token of this.translucentBgTokens) {
      root.setProperty(token, this.translucentBackgroundCss(theme, palette));
    }

    root.setProperty(
      '--overlay-backdrop',
      this.readableOverlay(palette.bgRgb),
    );
    root.setProperty(
      '--gradient-cover-caption',
      `linear-gradient(0deg, ${this.rgba(palette.bgRgb, 0.85)}, ${this.rgba(palette.bgRgb, 0)})`,
    );
  }

  private contrastCorrectedPalette(theme: CustomTheme): ColorPalette {
    const palette = customThemeToPalette(theme);
    const text = readableTextColor(customThemeBackdrops(theme), theme.text, TEXT_CONTRAST_THRESHOLD);
    if (text !== theme.text) {
      palette.text = text;
      palette.textRgb = hexToRgbString(text);
    }
    return palette;
  }

  clear(): void {
    this.colorPalette.clear();
    const root = document.documentElement.style;
    root.removeProperty('--overlay-backdrop');
    root.removeProperty('--gradient-cover-caption');
  }

  toDataUrl(file: File): Promise<string> {
    if (!file || !ACCEPTED_TYPES.includes(file.type)) {
      return Promise.reject(this.imageError('invalid-type'));
    }
    if (file.size > MAX_SOURCE_BYTES) {
      return Promise.reject(this.imageError('too-large'));
    }
    return this.readAsDataUrl(file)
      .then((dataUrl) => this.loadImage(dataUrl))
      .then((img) => this.scaleToDataUrl(img))
      .catch((err: unknown) => {
        if (err instanceof ImageError) throw err;
        throw this.imageError('read-failed');
      });
  }

  private readonly bgTokens = [
    '--bg-app',
    '--bg-controls',
  ];

  private readonly translucentBgTokens = [
    '--bg-header',
    '--bg-panel',
    '--bg-canvas',
  ];

  private backgroundCss(theme: CustomTheme): string {
    if (!CUSTOM_GRADIENT_KINDS.includes(theme.gradientKind)) {
      return DEFAULT_CUSTOM_THEME.background;
    }
    if (theme.gradientKind === 'solid') return theme.background;
    const [from, to] = customThemeBackdrops(theme);
    return `linear-gradient(135deg, ${from}, ${to})`;
  }

  private translucentBackgroundCss(theme: CustomTheme, palette: ColorPalette): string {
    if (!CUSTOM_GRADIENT_KINDS.includes(theme.gradientKind) || theme.gradientKind === 'solid') {
      return `rgba(${palette.bgRgb}, 0.4)`;
    }
    const [from, to] = customThemeBackdrops(theme);
    return `linear-gradient(135deg, ${this.rgba(hexToRgbString(from), 0.4)}, ${this.rgba(hexToRgbString(to), 0.4)})`;
  }

  private readableOverlay(bgRgb: string): string {
    const [r = 0, g = 0, b = 0] = bgRgb.split(',').map((v) => parseInt(v.trim(), 10) || 0);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return lum > 0.5 ? 'rgba(0, 0, 0, 0.55)' : 'rgba(0, 0, 0, 0.6)';
  }

  private rgba(rgb: string, alpha: number): string {
    return `rgba(${rgb}, ${alpha})`;
  }

  private imageError(code: ImageErrorCode): Error {
    return new ImageError(code);
  }

  private readAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new ImageError('read-failed'));
      reader.readAsDataURL(file);
    });
  }

  private loadImage(dataUrl: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new ImageError('read-failed'));
      img.src = dataUrl;
    });
  }

  private scaleToDataUrl(img: HTMLImageElement): string {
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImageError('read-failed');
    ctx.drawImage(img, 0, 0, width, height);

    let out = canvas.toDataURL('image/jpeg', 0.78);
    if (out.length > MAX_DATA_URL_LENGTH) {
      out = canvas.toDataURL('image/jpeg', 0.52);
    }
    if (out.length > MAX_DATA_URL_LENGTH) {
      throw new ImageError('too-large');
    }
    return out;
  }
}

class ImageError extends Error {
  readonly code: ImageErrorCode;
  constructor(code: ImageErrorCode) {
    super(code);
    this.code = code;
  }
}
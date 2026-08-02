export interface ColorPalette {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  brandRgb: string;
  accentRgb: string;
  bgRgb: string;
  textRgb: string;
}

export interface IColorPaletteService {
  extractFromImage(image: CanvasImageSource): ColorPalette;
  loadFromUrl(url: string): Promise<ColorPalette>;
  apply(palette: ColorPalette): void;
  clear(): void;
  readonly activePalette: ColorPalette | null;
}
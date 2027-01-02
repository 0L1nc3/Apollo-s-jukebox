import { ColorPaletteService } from './color-palette.service';
import { ColorPalette } from '../interfaces/color-palette.interface';
import {
  TEXT_CONTRAST_THRESHOLD,
  contrastRatioOf,
  minContrastOf,
  mixHexColors,
  rgbToHex,
} from '../utils/contrast.util';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function makeImage(fill: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): CanvasImageSource {
  const canvas = document.createElement('canvas');
  canvas.width = 200;
  canvas.height = 200;
  const ctx = canvas.getContext('2d')!;
  fill(ctx, 200, 200);
  return canvas;
}

function hexToRgb(hex: string): Rgb {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) throw new Error(`Invalid hex: ${hex}`);
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function wcagLum(c: Rgb): number {
  const lin = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

function contrast(a: Rgb, b: Rgb): number {
  const la = wcagLum(a);
  const lb = wcagLum(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function near(a: Rgb, expected: Rgb, tol: number): boolean {
  return (
    Math.abs(a.r - expected.r) <= tol &&
    Math.abs(a.g - expected.g) <= tol &&
    Math.abs(a.b - expected.b) <= tol
  );
}

describe('ColorPaletteService', () => {
  let service: ColorPaletteService;

  beforeEach(() => {
    service = new ColorPaletteService();
  });

  it('extracts a complete palette with all fields', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#123456';
      ctx.fillRect(0, 0, w, h);
    });
    const palette = service.extractFromImage(img);
    expect(palette.primary).toMatch(/^#[0-9a-f]{6}$/i);
    expect(palette.accent).toMatch(/^#[0-9a-f]{6}$/i);
    expect(palette.background).toMatch(/^#[0-9a-f]{6}$/i);
    expect(palette.surface).toMatch(/^#[0-9a-f]{6}$/i);
    expect(palette.text).toMatch(/^#[0-9a-f]{6}$/i);
    expect(palette.brandRgb).toContain(',');
    expect(palette.accentRgb).toContain(',');
    expect(palette.bgRgb).toContain(',');
    expect(palette.textRgb).toContain(',');
  });

  it('solid-color cover: background reflects the real dominant color', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#0a2a8c';
      ctx.fillRect(0, 0, w, h);
    });
    const palette = service.extractFromImage(img);
    const bg = hexToRgb(palette.background);
    expect(near(bg, { r: 10, g: 42, b: 140 }, 12)).toBeTrue();
    const brand = hexToRgb(palette.primary);
    expect(brand.b).toBeGreaterThan(brand.r);
    expect(brand.b).toBeGreaterThan(brand.g);
  });

  it('dark cover with vibrant accent: brand = accent, background = dark background', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#0d0d20';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d04040';
      ctx.fillRect(w * 0.35, h * 0.35, w * 0.3, h * 0.3);
    });
    const palette = service.extractFromImage(img);
    const bg = hexToRgb(palette.background);
    expect(bg.b).toBeGreaterThanOrEqual(bg.r);
    expect(wcagLum(bg)).toBeLessThan(0.2);
    const brand = hexToRgb(palette.primary);
    expect(brand.r).toBeGreaterThan(brand.g);
    expect(brand.r).toBeGreaterThan(brand.b);
  });

  it('light cover: dark text and contrast ≥ 4.5', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#2a9d3f';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.12, 0, Math.PI * 2);
      ctx.fill();
    });
    const palette = service.extractFromImage(img);
    const text = hexToRgb(palette.text);
    expect(wcagLum(text)).toBeLessThan(0.2);
    const bg = hexToRgb(palette.background);
    expect(contrast(text, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('dark cover: light text and contrast ≥ 4.5', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#05050a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.1, 0, Math.PI * 2);
      ctx.fill();
    });
    const palette = service.extractFromImage(img);
    const text = hexToRgb(palette.text);
    expect(wcagLum(text)).toBeGreaterThan(0.7);
    const bg = hexToRgb(palette.background);
    expect(contrast(text, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('monochrome cover: no crash and neutral background', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
    });
    const palette = service.extractFromImage(img);
    const bg = hexToRgb(palette.background);
    const max = Math.max(bg.r, bg.g, bg.b);
    const min = Math.min(bg.r, bg.g, bg.b);
    expect(max - min).toBeLessThan(12);
    expect(palette.primary).toBeTruthy();
  });

  it('cover with white border: background is not clouded by the border', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1048c0';
      ctx.fillRect(w * 0.08, h * 0.08, w * 0.84, h * 0.84);
    });
    const palette = service.extractFromImage(img);
    const bg = hexToRgb(palette.background);
    const brand = hexToRgb(palette.primary);
    expect(brand.b).toBeGreaterThan(brand.r);
    expect(contrast(hexToRgb(palette.text), bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('the chosen text keeps contrast against background and surface', () => {
    const img = makeImage((ctx, w, h) => {
      ctx.fillStyle = '#3a6ea5';
      ctx.fillRect(0, 0, w, h);
    });
    const palette = service.extractFromImage(img);
    const text = hexToRgb(palette.text);
    const bg = hexToRgb(palette.background);
    const surface = hexToRgb(palette.surface);
    const minContrast = Math.min(contrast(text, bg), contrast(text, surface));
    expect(minContrast).toBeGreaterThanOrEqual(4.5);
  });

  describe('apply() exposes the rgb tokens consumed by the spectrogram', () => {
    const palette: ColorPalette = {
      primary: '#e03030',
      accent: '#ff6a6a',
      background: '#e8e8e8',
      surface: '#f0f0f0',
      text: '#141418',
      brandRgb: '224, 48, 48',
      accentRgb: '255, 106, 106',
      bgRgb: '232, 232, 232',
      textRgb: '20, 20, 24',
    };

    afterEach(() => service.clear());

    const lum = (rgb: string): number => {
      const [r, g, b] = rgb.split(',').map((v) => Number(v.trim()));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    it('defines the five readable rgb tokens via getComputedStyle', () => {
      service.apply(palette);
      const style = getComputedStyle(document.documentElement);
      expect(style.getPropertyValue('--rgb-brand').trim()).toBe('224, 48, 48');
      expect(style.getPropertyValue('--rgb-brand-accent').trim()).toBe('255, 106, 106');
      expect(style.getPropertyValue('--rgb-text-highest').trim()).toBe('20, 20, 24');
      expect(style.getPropertyValue('--rgb-brand-dark').trim()).toMatch(/^\d+, \d+, \d+$/);
      expect(style.getPropertyValue('--rgb-brand-dimmer').trim()).toMatch(/^\d+, \d+, \d+$/);
    });

    it('derives visible dark stops without diluting them toward the background', () => {
      service.apply(palette);
      const style = getComputedStyle(document.documentElement);
      const brandLum = lum(style.getPropertyValue('--rgb-brand').trim());
      const darkLum = lum(style.getPropertyValue('--rgb-brand-dark').trim());
      const dimmerLum = lum(style.getPropertyValue('--rgb-brand-dimmer').trim());
      expect(darkLum).toBeLessThan(brandLum * 0.8);
      expect(dimmerLum).toBeLessThan(brandLum * 0.6);
    });
  });

  describe('apply() contrast guarantees', () => {
    const palettes: ColorPalette[] = [
      {
        primary: '#e03030',
        accent: '#ff6a6a',
        background: '#e8e8e8',
        surface: '#f0f0f0',
        text: '#141418',
        brandRgb: '224, 48, 48',
        accentRgb: '255, 106, 106',
        bgRgb: '232, 232, 232',
        textRgb: '20, 20, 24',
      },
      {
        primary: '#ff3366',
        accent: '#ffcc00',
        background: '#0b0d10',
        surface: '#111820',
        text: '#f5f5f5',
        brandRgb: '255, 51, 102',
        accentRgb: '255, 204, 0',
        bgRgb: '11, 13, 16',
        textRgb: '245, 245, 245',
      },
      {
        primary: '#777777',
        accent: '#888888',
        background: '#767676',
        surface: '#808080',
        text: '#dddddd',
        brandRgb: '119, 119, 119',
        accentRgb: '136, 136, 136',
        bgRgb: '118, 118, 118',
        textRgb: '221, 221, 221',
      },
    ];

    afterEach(() => service.clear());

    const parseRgba = (value: string): { hex: string; alpha: number } => {
      const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(value);
      if (!match) return { hex: '#000000', alpha: 0 };
      return {
        hex: rgbToHex({ r: +match[1], g: +match[2], b: +match[3] }),
        alpha: match[4] === undefined ? 1 : +match[4],
      };
    };

    const backdropsFor = (token: (name: string) => string): string[] => {
      const stops = [...token('--bg-app').matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
      const solid = token('--bg-solid');
      const surface = parseRgba(token('--bg-surface'));
      const raised = parseRgba(token('--bg-raised'));
      const values = new Set<string>([...stops, solid]);
      for (const stop of stops) {
        values.add(mixHexColors(stop, surface.hex, surface.alpha));
        values.add(mixHexColors(stop, raised.hex, raised.alpha));
      }
      return [...values];
    };

    it('keeps text and brand tokens readable across light, dark and mid-tone palettes', () => {
      const textTokens = [
        '--text-highest',
        '--text-high',
        '--text-base',
        '--text-soft',
        '--text-muted',
        '--text-dim',
        '--text-fainter',
        '--text-faint',
        '--text-subtle',
        '--brand-text',
        '--brand-accent',
      ];
      for (const palette of palettes) {
        service.apply(palette);
        const style = getComputedStyle(document.documentElement);
        const token = (name: string): string => style.getPropertyValue(name).trim();
        const backdrops = backdropsFor(token);
        expect(backdrops.length).toBeGreaterThan(2);
        for (const name of textTokens) {
          const value = token(name);
          expect(value).withContext(name).toMatch(/^#[0-9a-f]{6}$/i);
          expect(minContrastOf(value, backdrops))
            .withContext(`${name} for ${palette.background}`)
            .toBeGreaterThanOrEqual(TEXT_CONTRAST_THRESHOLD);
        }
        expect(
          contrastRatioOf(token('--brand'), token('--brand-contrast')),
        ).toBeGreaterThanOrEqual(TEXT_CONTRAST_THRESHOLD);
        service.clear();
      }
    });
  });

});

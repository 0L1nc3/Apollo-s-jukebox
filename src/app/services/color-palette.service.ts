import { Injectable } from '@angular/core';
import {
  ColorPalette,
  IColorPaletteService,
} from '../interfaces/color-palette.interface';
import {
  READABLE_LIGHT,
  TEXT_CONTRAST_THRESHOLD,
  minContrastOf,
  mixHexColors,
  parseHexToRgb,
  readableTextColor,
  readableTone,
  wcagLuminanceOf,
} from '../utils/contrast.util';

const BACKDROP_CONTRAST_TARGET = 5.5;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Sample {
  r: number;
  g: number;
  b: number;
}

interface Box {
  samples: Sample[];
  rMin: number;
  rMax: number;
  gMin: number;
  gMax: number;
  bMin: number;
  bMax: number;
}

interface Cluster extends Rgb {
  n: number;
  sat: number;
  lum: number;
}

const SAMPLE_SIZE = 100;
const QUANT_BUCKETS = 24;
const CENTRAL_FRACTION = 0.3;

@Injectable()
export class ColorPaletteService implements IColorPaletteService {
  private readonly cache = new Map<string, ColorPalette>();

  extractFromImage(image: CanvasImageSource): ColorPalette {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D context not available');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);

    const samples = this.collectSamples(data);
    const clusters = samples.length > 0 ? this.quantize(samples) : null;
    if (!clusters) {
      const palette = this.buildPalette(
        { r: 10, g: 10, b: 12 },
        { r: 10, g: 10, b: 12 },
        { r: 220, g: 20, b: 60 },
        { r: 240, g: 48, b: 88 },
        { r: 255, g: 255, b: 255 },
      );
      return palette;
    }

    const palette = this.selectRoles(clusters);
    return palette;
  }

  loadFromUrl(url: string): Promise<ColorPalette> {
    const cached = this.cache.get(url);
    if (cached) return Promise.resolve(cached);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const palette = this.extractFromImage(img);
          this.cache.set(url, palette);
          resolve(palette);
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = () => reject(new Error('Could not load cover art'));
      img.src = url;
    });
  }

  apply(palette: ColorPalette): void {
    const root = document.documentElement.style;
    const p = palette;
    const baseText = readableTextColor(
      [p.background],
      p.text,
      TEXT_CONTRAST_THRESHOLD,
    );
    const bgPrimary = this.adjustBackdrop(
      p.primary,
      baseText,
      BACKDROP_CONTRAST_TARGET,
    );
    const bgAccent = this.adjustBackdrop(
      p.accent,
      baseText,
      BACKDROP_CONTRAST_TARGET,
    );
    const gradient = `linear-gradient(135deg, ${bgPrimary}, ${bgAccent})`;
    const brandRgb = this.parseRgb(p.brandRgb);
    const accentRgb = this.parseRgb(p.accentRgb);
    const backdrops = this.dynamicBackdrops(p.background, bgPrimary, bgAccent);
    const brandText = this.pickBrandText(brandRgb, backdrops);
    const accentText = this.pickBrandText(accentRgb, backdrops);
    const brandContrast = readableTextColor(
      [this.toHex(brandRgb)],
      READABLE_LIGHT,
      TEXT_CONTRAST_THRESHOLD,
    );
    root.setProperty('--brand-text', this.toHex(brandText));
    root.setProperty('--brand-contrast', brandContrast);
    root.setProperty('--bg-app', gradient);
    root.setProperty('--bg-header', gradient);
    root.setProperty('--bg-controls', gradient);
    root.setProperty('--bg-panel', gradient);
    root.setProperty('--bg-canvas', gradient);
    root.setProperty('--bg-surface', this.rgba(p.bgRgb, 0.4));
    root.setProperty('--bg-raised', this.rgba(p.bgRgb, 0.55));
    root.setProperty('--bg-solid', p.background);
    root.setProperty('--bg-hover', this.rgba(p.textRgb, 0.08));
    root.setProperty('--bg-active', this.rgba(p.textRgb, 0.12));

    const textTokens: Array<[string, number]> = [
      ['--text-highest', 0],
      ['--text-high', 0.08],
      ['--text-base', 0.14],
      ['--text-soft', 0.22],
      ['--text-muted', 0.3],
      ['--text-dim', 0.36],
      ['--text-fainter', 0.42],
      ['--text-faint', 0.48],
      ['--text-subtle', 0.54],
    ];
    for (const [token, dim] of textTokens) {
      root.setProperty(
        token,
        readableTone(backdrops, baseText, dim, TEXT_CONTRAST_THRESHOLD),
      );
    }

    root.setProperty('--brand', p.primary);
    root.setProperty('--brand-hover', this.rgba(p.brandRgb, 0.8));
    root.setProperty('--brand-dark', this.mix(p.primary, p.background, 0.4));
    root.setProperty('--brand-dimmer', this.mix(p.primary, p.background, 0.7));
    root.setProperty('--brand-accent', this.toHex(accentText));

    root.setProperty('--brand-tint-soft', this.rgba(p.brandRgb, 0.06));
    root.setProperty('--brand-tint-2', this.rgba(p.brandRgb, 0.09));
    root.setProperty('--brand-tint-mid', this.rgba(p.brandRgb, 0.12));
    root.setProperty('--brand-tint-strong', this.rgba(p.brandRgb, 0.18));
    root.setProperty('--brand-tint-border', this.rgba(p.brandRgb, 0.32));

    root.setProperty('--border-subtle', this.mix(p.background, p.surface, 0.5));
    root.setProperty('--border-default', this.rgba(p.textRgb, 0.12));
    root.setProperty('--border-soft', this.rgba(p.textRgb, 0.16));
    root.setProperty('--border-strong', this.rgba(p.textRgb, 0.24));
    root.setProperty('--border-control', this.rgba(p.textRgb, 0.3));
    root.setProperty('--border-control-2', this.rgba(p.textRgb, 0.4));

    root.setProperty('--control-track', this.rgba(p.textRgb, 0.2));

    root.setProperty('--scroll-track', p.background);
    root.setProperty('--scroll-thumb', this.rgba(p.textRgb, 0.28));
    root.setProperty('--scroll-thumb-hover', this.rgba(p.textRgb, 0.44));

    root.setProperty('--gradient-seekbar', `linear-gradient(90deg, ${this.mix(p.primary, p.background, 0.5)}, ${p.primary})`);

    root.setProperty('--glow-brand-strong', this.rgba(p.brandRgb, 0.5));
    root.setProperty('--glow-brand-soft', this.rgba(p.brandRgb, 0.2));

    root.setProperty('--rgb-brand', p.brandRgb);
    root.setProperty('--rgb-brand-dark', this.rgbStringOf(this.darkenTo(this.parseRgb(p.brandRgb), 0.6)));
    root.setProperty('--rgb-brand-dimmer', this.rgbStringOf(this.darkenTo(this.parseRgb(p.brandRgb), 0.35)));
    root.setProperty('--rgb-brand-accent', p.accentRgb);
    root.setProperty('--rgb-text-highest', p.textRgb);
    root.setProperty(
      '--color-scheme',
      this.wcagLuminance(this.parseRgb(p.bgRgb)) < 0.5 ? 'dark' : 'light',
    );
  }

  clear(): void {
    const root = document.documentElement.style;
    const keys = [
      '--bg-app', '--bg-header', '--bg-controls', '--bg-panel', '--bg-canvas',
      '--bg-surface', '--bg-raised', '--bg-solid', '--bg-hover', '--bg-active',
      '--text-highest', '--text-high', '--text-base', '--text-soft',
      '--text-muted', '--text-dim', '--text-fainter', '--text-faint', '--text-subtle',
      '--brand', '--brand-text', '--brand-hover', '--brand-dark', '--brand-dimmer', '--brand-accent', '--brand-contrast',
      '--brand-tint-soft', '--brand-tint-2', '--brand-tint-mid', '--brand-tint-strong', '--brand-tint-border',
      '--border-subtle', '--border-default', '--border-soft', '--border-strong',
      '--border-control', '--border-control-2',
      '--control-track',
      '--scroll-track', '--scroll-thumb', '--scroll-thumb-hover',
      '--gradient-seekbar', '--glow-brand-strong', '--glow-brand-soft',
      '--rgb-brand', '--rgb-brand-dark', '--rgb-brand-dimmer', '--rgb-brand-accent', '--rgb-text-highest',
      '--color-scheme',
    ];
    for (const k of keys) root.removeProperty(k);
  }

  private collectSamples(data: Uint8ClampedArray): Sample[] {
    const samples: Sample[] = [];
    const size = SAMPLE_SIZE;
    const center = size / 2;
    const half = size * CENTRAL_FRACTION;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        if (data[i + 3] < 128) continue;
        const sample: Sample = { r: data[i], g: data[i + 1], b: data[i + 2] };
        samples.push(sample);
        if (Math.abs(x - center) <= half && Math.abs(y - center) <= half) {
          samples.push(sample, sample);
        }
      }
    }
    return samples;
  }

  private quantize(samples: Sample[]): Cluster[] {
    const boxes: Box[] = [this.makeBox(samples)];
    while (boxes.length < QUANT_BUCKETS) {
      const box = boxes.reduce((a, b) =>
        this.boxRange(a) > this.boxRange(b) ? a : b,
      );
      const rRange = box.rMax - box.rMin;
      const gRange = box.gMax - box.gMin;
      const bRange = box.bMax - box.bMin;
      if (rRange === 0 && gRange === 0 && bRange === 0) break;

      let channel: 'r' | 'g' | 'b' = 'r';
      if (gRange >= rRange && gRange >= bRange) channel = 'g';
      else if (bRange >= rRange && bRange >= gRange) channel = 'b';

      box.samples.sort((a, b) => a[channel] - b[channel]);
      const mid = Math.floor(box.samples.length / 2);
      if (mid === 0 || mid === box.samples.length) break;
      const first = box.samples.slice(0, mid);
      const second = box.samples.slice(mid);
      const idx = boxes.indexOf(box);
      boxes.splice(idx, 1, this.makeBox(first), this.makeBox(second));
    }

    return boxes.map((box) => {
      let tr = 0, tg = 0, tb = 0;
      for (const s of box.samples) {
        tr += s.r;
        tg += s.g;
        tb += s.b;
      }
      const n = box.samples.length;
      const rgb: Rgb = { r: tr / n, g: tg / n, b: tb / n };
      return {
        ...rgb,
        n,
        sat: this.saturation(rgb.r, rgb.g, rgb.b),
        lum: this.luminance(rgb.r, rgb.g, rgb.b),
      };
    });
  }

  private makeBox(samples: Sample[]): Box {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (const s of samples) {
      if (s.r < rMin) rMin = s.r;
      if (s.r > rMax) rMax = s.r;
      if (s.g < gMin) gMin = s.g;
      if (s.g > gMax) gMax = s.g;
      if (s.b < bMin) bMin = s.b;
      if (s.b > bMax) bMax = s.b;
    }
    return { samples, rMin, rMax, gMin, gMax, bMin, bMax };
  }

  private boxRange(b: Box): number {
    return b.rMax - b.rMin + (b.gMax - b.gMin) + (b.bMax - b.bMin);
  }

  private selectRoles(clusters: Cluster[]): ColorPalette {
    const ordered = [...clusters].sort((a, b) => b.n - a.n);
    const dominant = ordered[0];

    const muted =
      ordered.find((c) => c.sat >= 0.06 && c.lum >= 8 && c.lum <= 235) ??
      dominant;
    const background = this.clampLum(muted, 10, 210);

    const vibrantCands = clusters
      .filter((c) => c.sat >= 0.25 && c.lum > 30 && c.lum < 243)
      .sort((a, b) => this.vibrantScore(b) - this.vibrantScore(a));
    const vibrant = vibrantCands[0] ?? muted;

    const brand = this.liftSaturation(vibrant, 0.45);
    const accent =
      vibrantCands[1] ??
      this.brighten(
        vibrantCands[0] ?? vibrant,
        0.2,
      );
    const surface = this.mixColors(background, brand, 0.06);

    const text = this.chooseTextColor(background, surface);

    return this.buildPalette(
      brand,
      accent,
      background,
      surface,
      text,
    );
  }

  private buildPalette(
    brand: Rgb,
    accent: Rgb,
    background: Rgb,
    surface: Rgb,
    text: Rgb,
  ): ColorPalette {
    const palette: ColorPalette = {
      primary: this.toHex(brand),
      accent: this.toHex(accent),
      background: this.toHex(background),
      surface: this.toHex(surface),
      text: this.toHex(text),
      brandRgb: this.toRgbString(brand),
      accentRgb: this.toRgbString(accent),
      bgRgb: this.toRgbString(background),
      textRgb: this.toRgbString(text),
    };
    return palette;
  }

  private dynamicBackdrops(
    background: string,
    bgPrimary: string,
    bgAccent: string,
  ): string[] {
    const backdrops = new Set<string>([background, bgPrimary, bgAccent]);
    for (const stop of [bgPrimary, bgAccent, background]) {
      backdrops.add(mixHexColors(stop, background, 0.4));
      backdrops.add(mixHexColors(stop, background, 0.55));
    }
    return [...backdrops];
  }

  private adjustBackdrop(color: string, text: string, target: number): string {
    if (minContrastOf(color, [text]) >= target) return color;
    const away = wcagLuminanceOf(text) > 0.5 ? '#000000' : '#ffffff';
    let last = color;
    for (let i = 1; i <= 100; i++) {
      const candidate = mixHexColors(color, away, i / 100);
      last = candidate;
      if (minContrastOf(candidate, [text]) >= target) return candidate;
    }
    return last;
  }

  private pickBrandText(brand: Rgb, backdrops: string[]): Rgb {
    const [h, s, l] = this.toHsl(brand);
    const brandHex = this.toHex(brand);
    if (minContrastOf(brandHex, backdrops) >= TEXT_CONTRAST_THRESHOLD) {
      return brand;
    }
    let best = brand;
    let bestMin = minContrastOf(brandHex, backdrops);
    for (let i = 1; i <= 48; i++) {
      const step = i / 50;
      const candidates: Rgb[] = [
        this.fromHsl(h, s, Math.max(0.02, l * (1 - step))),
        this.fromHsl(h, s, Math.min(0.98, l + (1 - l) * step)),
      ];
      for (const candidate of candidates) {
        const contrast = minContrastOf(this.toHex(candidate), backdrops);
        if (contrast >= TEXT_CONTRAST_THRESHOLD) return candidate;
        if (contrast > bestMin) {
          bestMin = contrast;
          best = candidate;
        }
      }
    }
    return parseHexToRgb(
      readableTextColor(backdrops, this.toHex(best), TEXT_CONTRAST_THRESHOLD),
    );
  }

  private chooseTextColor(background: Rgb, surface: Rgb): Rgb {
    const white = { r: 255, g: 255, b: 255 };
    const dark = { r: 20, g: 20, b: 24 };
    const bgLum = this.wcagLuminance(background);
    const surfLum = this.wcagLuminance(surface);
    const whiteBg = this.contrastRatio(bgLum, this.wcagLuminance(white));
    const whiteSurf = this.contrastRatio(surfLum, this.wcagLuminance(white));
    const darkBg = this.contrastRatio(this.wcagLuminance(dark), bgLum);
    const darkSurf = this.contrastRatio(this.wcagLuminance(dark), surfLum);
    const minWhite = Math.min(whiteBg, whiteSurf);
    const minDark = Math.min(darkBg, darkSurf);
    return minWhite >= minDark ? white : dark;
  }

  private vibrantScore(c: Cluster): number {
    return c.sat * c.sat * Math.log(c.n + 1);
  }

  private wcagLuminance(c: Rgb): number {
    const lin = (v: number): number => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return (
      0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b)
    );
  }

  private contrastRatio(a: number, b: number): number {
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    return (hi + 0.05) / (lo + 0.05);
  }

  private luminance(r: number, g: number, b: number): number {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  private saturation(r: number, g: number, b: number): number {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max === 0) return 0;
    return (max - min) / max;
  }

  private clampLum(c: Rgb, min: number, max: number): Rgb {
    const lum = this.luminance(c.r, c.g, c.b);
    if (lum >= min && lum <= max) return c;
    const target = Math.max(min, Math.min(max, lum));
    const scale = lum > 0 ? target / lum : 1;
    return { r: c.r * scale, g: c.g * scale, b: c.b * scale };
  }

  private liftSaturation(c: Rgb, target: number): Rgb {
    const [h, s, l] = this.toHsl(c);
    if (s >= target) return c;
    return this.fromHsl(h, target, l);
  }

  private toHsl(c: Rgb): [number, number, number] {
    const r = c.r / 255;
    const g = c.g / 255;
    const b = c.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h: number;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    return [h * 60, s, l];
  }

  private fromHsl(h: number, s: number, l: number): Rgb {
    const hue = ((h % 360) + 360) % 360 / 360;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const to = (t: number): number => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const round = (v: number) => Math.round(v * 255);
    return {
      r: round(to(hue + 1 / 3)),
      g: round(to(hue)),
      b: round(to(hue - 1 / 3)),
    };
  }

  private brighten(c: Rgb, amt: number): Rgb {
    return { r: c.r + (255 - c.r) * amt, g: c.g + (255 - c.g) * amt, b: c.b + (255 - c.b) * amt };
  }

  private darkenTo(c: Rgb, scale: number): Rgb {
    return { r: c.r * scale, g: c.g * scale, b: c.b * scale };
  }

  private mixColors(a: Rgb, b: Rgb, amt: number): Rgb {
    return {
      r: a.r + (b.r - a.r) * amt,
      g: a.g + (b.g - a.g) * amt,
      b: a.b + (b.b - a.b) * amt,
    };
  }

  private toRgbString(c: Rgb): string {
    return `${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}`;
  }

  private toHex(c: Rgb): string {
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    const h = (v: number) => clamp(v).toString(16).padStart(2, '0');
    return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
  }

  private mix(from: string, into: string, amt: number): string {
    const a = this.parseRgb(from);
    const b = this.parseRgb(into);
    return this.toHex({
      r: a.r + (b.r - a.r) * amt,
      g: a.g + (b.g - a.g) * amt,
      b: a.b + (b.b - a.b) * amt,
    });
  }

  private rgbStringOf(c: Rgb): string {
    return this.toRgbString(c);
  }

  private parseRgb(s: string): Rgb {
    const m = s.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (m) return { r: +m[1], g: +m[2], b: +m[3] };
    return { r: 0, g: 0, b: 0 };
  }

  private rgba(textGroup: string, alpha: number): string {
    return `rgba(${textGroup}, ${alpha})`;
  }
}

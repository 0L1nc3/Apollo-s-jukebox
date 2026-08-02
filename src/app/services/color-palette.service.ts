import { Injectable } from '@angular/core';
import {
  ColorPalette,
  IColorPaletteService,
} from '../interfaces/color-palette.interface';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Bucket {
  r: number;
  g: number;
  b: number;
  n: number;
}

@Injectable()
export class ColorPaletteService implements IColorPaletteService {
  private _activePalette: ColorPalette | null = null;

  get activePalette(): ColorPalette | null {
    return this._activePalette;
  }

  extractFromImage(image: CanvasImageSource): ColorPalette {
    const size = 56;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D context not available');
    ctx.drawImage(image, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const all = new Map<number, Bucket>();
    const dark = new Map<number, Bucket>();
    const vibrant = new Map<number, Bucket>();
    let sumR = 0, sumG = 0, sumB = 0, count = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const sat = this.saturation(r, g, b);
      const lum = this.luminance(r, g, b);
      sumR += r; sumG += g; sumB += b; count++;

      const add = (map: Map<number, Bucket>, key: number) => {
        const cur = map.get(key);
        if (cur) { cur.r += r; cur.g += g; cur.b += b; cur.n++; }
        else map.set(key, { r, g, b, n: 1 });
      };
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      add(all, key);
      if (lum < 70) add(dark, key);
      if (sat > 0.28 && lum > 40 && lum < 240) add(vibrant, key);
    }

    const average = (map: Map<number, Bucket>, fallback: Rgb): Rgb => {
      if (map.size === 0) return fallback;
      let tr = 0, tg = 0, tb = 0, tn = 0;
      for (const bl of map.values()) { tr += bl.r; tg += bl.g; tb += bl.b; tn += bl.n; }
      return { r: tr / tn, g: tg / tn, b: tb / tn };
    };

    const overallAvg: Rgb = { r: sumR / count, g: sumG / count, b: sumB / count };
    const bg = average(dark, this.darkenTo(overallAvg, 0.35));
    const primary = this.pickPrimary(vibrant, all, overallAvg);
    const brand = this.saturate(this.brighten(primary, 0.12));
    const accent = this.saturate(this.brighten(brand, 0.28));
    const surface = this.brighten(bg, 0.06);
    const text = this.textColorFor(bg);

    const palette: ColorPalette = {
      primary: this.toHex(brand),
      accent: this.toHex(accent),
      background: this.toHex(bg),
      surface: this.toHex(surface),
      text: this.toHex(text),
      brandRgb: this.toRgbString(brand),
      accentRgb: this.toRgbString(accent),
      bgRgb: this.toRgbString(bg),
      textRgb: this.toRgbString(text),
    };
    this._activePalette = palette;
    return palette;
  }

  loadFromUrl(url: string): Promise<ColorPalette> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          resolve(this.extractFromImage(img));
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = () => reject(new Error('No se pudo cargar la portada'));
      img.src = url;
    });
  }

  apply(palette: ColorPalette): void {
    const root = document.documentElement.style;
    const p = palette;
    root.setProperty('--bg-app', p.background);
    root.setProperty('--bg-header', p.background);
    root.setProperty('--bg-controls', p.background);
    root.setProperty('--bg-panel', p.background);
    root.setProperty('--bg-canvas', p.background);
    root.setProperty('--bg-surface', p.surface);
    root.setProperty('--bg-raised', this.mix(p.background, p.primary, 0.1));
    root.setProperty('--bg-hover', this.rgba(p.textRgb, 0.08));
    root.setProperty('--bg-active', this.rgba(p.textRgb, 0.12));

    root.setProperty('--text-highest', p.text);
    root.setProperty('--text-high', this.mix(p.text, p.primary, 0.05));
    root.setProperty('--text-base', this.rgba(p.textRgb, 0.9));
    root.setProperty('--text-soft', this.rgba(p.textRgb, 0.78));
    root.setProperty('--text-muted', this.rgba(p.textRgb, 0.68));
    root.setProperty('--text-dim', this.rgba(p.textRgb, 0.6));
    root.setProperty('--text-fainter', this.rgba(p.textRgb, 0.52));
    root.setProperty('--text-faint', this.rgba(p.textRgb, 0.4));
    root.setProperty('--text-subtle', this.rgba(p.textRgb, 0.32));

    root.setProperty('--brand', p.primary);
    root.setProperty('--brand-hover', this.rgba(p.brandRgb, 0.8));
    root.setProperty('--brand-dark', this.mix(p.primary, p.background, 0.4));
    root.setProperty('--brand-dimmer', this.mix(p.primary, p.background, 0.7));
    root.setProperty('--brand-accent', p.accent);
    root.setProperty('--brand-contrast', this.rgba(p.bgRgb, 1));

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
    root.setProperty('--rgb-brand-dark', this.rgbStringOf(this.mixRgb(p.brandRgb, p.bgRgb, 0.5)));
    root.setProperty('--rgb-brand-dimmer', this.rgbStringOf(this.mixRgb(p.brandRgb, p.bgRgb, 0.75)));
    root.setProperty('--rgb-brand-accent', p.accentRgb);
    root.setProperty('--rgb-text-highest', '255, 255, 255');
  }

  clear(): void {
    const root = document.documentElement.style;
    const keys = [
      '--bg-app', '--bg-header', '--bg-controls', '--bg-panel', '--bg-canvas',
      '--bg-surface', '--bg-raised', '--bg-hover', '--bg-active',
      '--text-highest', '--text-high', '--text-base', '--text-soft',
      '--text-muted', '--text-dim', '--text-fainter', '--text-faint', '--text-subtle',
      '--brand', '--brand-hover', '--brand-dark', '--brand-dimmer', '--brand-accent', '--brand-contrast',
      '--brand-tint-soft', '--brand-tint-2', '--brand-tint-mid', '--brand-tint-strong', '--brand-tint-border',
      '--border-subtle', '--border-default', '--border-soft', '--border-strong',
      '--border-control', '--border-control-2',
      '--control-track',
      '--scroll-track', '--scroll-thumb', '--scroll-thumb-hover',
      '--gradient-seekbar', '--glow-brand-strong', '--glow-brand-soft',
      '--rgb-brand', '--rgb-brand-dark', '--rgb-brand-dimmer', '--rgb-brand-accent', '--rgb-text-highest',
    ];
    for (const k of keys) root.removeProperty(k);
    this._activePalette = null;
  }

  private pickPrimary(vibrant: Map<number, Bucket>, all: Map<number, Bucket>, fallback: Rgb): Rgb {
    const vib = this.mostSaturated(vibrant);
    if (vib) return vib;
    const freq = this.mostFrequent(all);
    if (freq) return freq;
    return fallback;
  }

  private mostSaturated(map: Map<number, Bucket>): Rgb | null {
    let best: Bucket | null = null;
    let bestScore = -1;
    for (const b of map.values()) {
      const avg = { r: b.r / b.n, g: b.g / b.n, b: b.b / b.n };
      const score = this.saturation(avg.r, avg.g, avg.b) * Math.log(b.n + 1);
      if (score > bestScore) { bestScore = score; best = b; }
    }
    if (!best) return null;
    return { r: best.r / best.n, g: best.g / best.n, b: best.b / best.n };
  }

  private mostFrequent(map: Map<number, Bucket>): Rgb | null {
    let best: Bucket | null = null;
    for (const b of map.values()) if (!best || b.n > best.n) best = b;
    if (!best) return null;
    return { r: best.r / best.n, g: best.g / best.n, b: best.b / best.n };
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

  private textColorFor(bg: Rgb): Rgb {
    return this.luminance(bg.r, bg.g, bg.b) < 128 ? { r: 255, g: 255, b: 255 } : { r: 16, g: 16, b: 20 };
  }

  private toRgbString(c: Rgb): string {
    return `${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}`;
  }

  private toHex(c: Rgb): string {
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    const h = (v: number) => clamp(v).toString(16).padStart(2, '0');
    return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
  }

  private brighten(c: Rgb, amt: number): Rgb {
    return { r: c.r + (255 - c.r) * amt, g: c.g + (255 - c.g) * amt, b: c.b + (255 - c.b) * amt };
  }

  private darkenTo(c: Rgb, factor: number): Rgb {
    const lum = this.luminance(c.r, c.g, c.b);
    const target = Math.min(lum, 32 * factor);
    const scale = lum > 0 ? target / lum : 1;
    return { r: c.r * scale, g: c.g * scale, b: c.b * scale };
  }

  private saturate(c: Rgb): Rgb {
    const max = Math.max(c.r, c.g, c.b);
    const min = Math.min(c.r, c.g, c.b);
    if (max === min) return c;
    const l = (max + min) / 2;
    const d = (max - min);
    const s = l > 0 ? d / (2 - (max + min)) : 0;
    const target = 0.75;
    const factor = s > 0 ? target / s : 1;
    const to = (v: number) => {
      const m = (v - l) * factor + l;
      return Math.max(0, Math.min(255, m));
    };
    return { r: to(c.r), g: to(c.g), b: to(c.b) };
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

  private mixRgb(from: string, into: string, amt: number): Rgb {
    const a = this.parseRgb(from);
    const b = this.parseRgb(into);
    return {
      r: a.r + (b.r - a.r) * amt,
      g: a.g + (b.g - a.g) * amt,
      b: a.b + (b.b - a.b) * amt,
    };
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
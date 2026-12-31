export const READABLE_DARK = '#141418';
export const READABLE_LIGHT = '#ffffff';

export const CONTRAST_THRESHOLD = 4;
export const TEXT_CONTRAST_THRESHOLD = 4.5;
export const ICON_CONTRAST_THRESHOLD = 3;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function parseHexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return { r: 0, g: 0, b: 0 };
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (v: number): number => Math.max(0, Math.min(255, Math.round(v)));
  const h = (v: number): string => clamp(v).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export function mixHexColors(from: string, to: string, amount: number): string {
  const a = parseHexToRgb(from);
  const b = parseHexToRgb(to);
  const mix = Math.max(0, Math.min(1, amount));
  return rgbToHex({
    r: a.r + (b.r - a.r) * mix,
    g: a.g + (b.g - a.g) * mix,
    b: a.b + (b.b - a.b) * mix,
  });
}

export function wcagLuminanceOf(hex: string): number {
  const { r, g, b } = parseHexToRgb(hex);
  const lin = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatioOf(a: string, b: string): number {
  const la = wcagLuminanceOf(a);
  const lb = wcagLuminanceOf(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

export function minContrastOf(text: string, backdrops: string[]): number {
  let min = Infinity;
  for (const bg of backdrops) {
    const ratio = contrastRatioOf(text, bg);
    if (ratio < min) min = ratio;
  }
  return min === Infinity ? 0 : min;
}

export function readableTextColor(
  backdrops: string[],
  preferred: string,
  threshold: number = CONTRAST_THRESHOLD,
): string {
  if (minContrastOf(preferred, backdrops) >= threshold) return preferred;
  const lightMin = minContrastOf(READABLE_LIGHT, backdrops);
  const darkMin = minContrastOf(READABLE_DARK, backdrops);
  if (Math.max(lightMin, darkMin) >= threshold) {
    return lightMin >= darkMin ? READABLE_LIGHT : READABLE_DARK;
  }
  const blackMin = minContrastOf('#000000', backdrops);
  return blackMin > Math.max(lightMin, darkMin) ? '#000000' : READABLE_LIGHT;
}

/**
 * Returns a readable color derived from `preferred`, dimmed toward its opposite
 * polarity by at most `dim` while keeping the requested contrast on every backdrop.
 */
export function readableTone(
  backdrops: string[],
  preferred: string,
  dim: number,
  threshold: number = TEXT_CONTRAST_THRESHOLD,
): string {
  const base = readableTextColor(backdrops, preferred, threshold);
  if (dim <= 0) return base;
  const away = wcagLuminanceOf(base) > 0.5 ? '#000000' : '#ffffff';
  let maxDim = 0;
  for (let i = 1; i <= 100; i++) {
    const candidate = mixHexColors(base, away, i / 100);
    if (minContrastOf(candidate, backdrops) < threshold) break;
    maxDim = i / 100;
  }
  const candidate = mixHexColors(base, away, maxDim * dim);
  return minContrastOf(candidate, backdrops) >= threshold ? candidate : base;
}

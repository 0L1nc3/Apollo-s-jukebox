export const READABLE_DARK = '#141418';
export const READABLE_LIGHT = '#ffffff';

export const CONTRAST_THRESHOLD = 4;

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
): string {
  if (minContrastOf(preferred, backdrops) >= CONTRAST_THRESHOLD) return preferred;
  const lightMin = minContrastOf(READABLE_LIGHT, backdrops);
  const darkMin = minContrastOf(READABLE_DARK, backdrops);
  return lightMin >= darkMin ? READABLE_LIGHT : READABLE_DARK;
}
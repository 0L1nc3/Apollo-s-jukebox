export interface SolidTint {
  kind: 'solid';
  rgb: string;
}

export interface GradientTint {
  kind: 'gradient';
  from: string;
  to: string;
}

export type SurfaceTint = SolidTint | GradientTint;

const HEX6_RE = /^#([0-9a-f]{6})$/i;
const HEX3_RE = /^#([0-9a-f]{3})$/i;
const GRADIENT_RE = /^linear-gradient\s*\(\s*135deg\s*,\s*(.+),\s*(.+)\s*\)$/i;

function hexToRgb(hex: string): string {
  const m = HEX6_RE.exec(hex);
  if (m) {
    const n = parseInt(m[1], 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }
  const s = HEX3_RE.exec(hex);
  if (s) {
    const v = s[1];
    const r = parseInt(v[0] + v[0], 16);
    const g = parseInt(v[1] + v[1], 16);
    const b = parseInt(v[2] + v[2], 16);
    return `${r}, ${g}, ${b}`;
  }
  return '';
}

function rgbTuple(value: string): string {
  const m = /^rgba?\s*\(\s*([0-9]+)\s*,\s*([0-9]+)\s*,\s*([0-9]+)/i.exec(value);
  if (!m) return '';
  return `${m[1]}, ${m[2]}, ${m[3]}`;
}

/** Parses an app surface value (hex or our 135deg two-stop gradient) into its RGB channels. */
export function parseSurfaceTint(css: string): SurfaceTint | null {
  const value = css.trim();
  if (!value) return null;
  const lowercase = value.toLowerCase();
  if (lowercase.startsWith('linear-gradient')) {
    const g = GRADIENT_RE.exec(lowercase);
    if (g) {
      const from = normalizeChannel(g[1]);
      const to = normalizeChannel(g[2]);
      if (from && to) return { kind: 'gradient', from, to };
    }
    return null;
  }
  const solid = normalizeChannel(lowercase);
  return solid ? { kind: 'solid', rgb: solid } : null;
}

function normalizeChannel(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('#')) return hexToRgb(trimmed);
  if (trimmed.startsWith('rgb')) return rgbTuple(trimmed);
  return '';
}

/** Composes a translucent surface value (solid or gradient) from a tint. */
export function translucentValue(tint: SurfaceTint, alpha: number): string {
  if (tint.kind === 'solid') return `rgba(${tint.rgb}, ${alpha})`;
  return `linear-gradient(135deg, rgba(${tint.from}, ${alpha}), rgba(${tint.to}, ${alpha}))`;
}
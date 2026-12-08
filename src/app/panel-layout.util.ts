export const PANEL_MIN = 5;

export const PANEL_VIZ_MIN = 15;

export const PANEL_COLLAPSE = 25;

export interface PanelLayout {
  list: number;
  lyrics: number;
}

export const PANEL_DEFAULTS: PanelLayout = { list: 30, lyrics: 40 };

const MAX = 100;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function adjustPanelWidths(
  current: PanelLayout,
  divider: 0 | 1,
  deltaPct: number,
): PanelLayout {
  const list = current.list;
  const lyrics = current.lyrics;
  const viz = MAX - list - lyrics;

  if (divider === 0) {
    const maxList = list + lyrics - PANEL_MIN;
    const newList = clampValue(list + deltaPct, PANEL_MIN, maxList);
    return { list: round1(newList), lyrics: round1(list + lyrics - newList) };
  }

  const maxLyrics = MAX - list - PANEL_VIZ_MIN;
  const newLyrics = clampValue(lyrics + deltaPct, PANEL_MIN, maxLyrics);
  return { list: round1(list), lyrics: round1(newLyrics) };
}

export function sanitizePanelLayout(value: PanelLayout | null | undefined): PanelLayout {
  if (!value) return PANEL_DEFAULTS;
  const { list, lyrics } = value;
  if (!Number.isFinite(list) || !Number.isFinite(lyrics)) return PANEL_DEFAULTS;
  const viz = MAX - list - lyrics;
  if (!Number.isFinite(viz)) return PANEL_DEFAULTS;
  const ok = [list, lyrics, viz].every((w) => w >= PANEL_MIN && w <= MAX - 2 * PANEL_MIN);
  return ok ? { list: round1(list), lyrics: round1(lyrics) } : PANEL_DEFAULTS;
}

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
import { LyricLine } from '../models/song.model';

export interface LineWindow {
  index: number;
  text: string;
  start: number;
  end: number;
}

const MAX_WINDOW_SECONDS = 8;
const INSTRUMENTAL_RE = /^[♪\s]+$/;

function hasPlayableText(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && !INSTRUMENTAL_RE.test(trimmed);
}

export function buildLineWindows(
  lines: LyricLine[],
  duration: number,
): LineWindow[] {
  const sorted = lines
    .filter((line) => Number.isFinite(line.time))
    .map((line, order) => ({ time: line.time, text: line.text, order }))
    .sort((a, b) => a.time - b.time || a.order - b.order);
  const knownDuration = Number.isFinite(duration) && duration > 0 ? duration : null;
  const windows: LineWindow[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const entry = sorted[i];
    if (knownDuration !== null && entry.time >= knownDuration) continue;
    if (!hasPlayableText(entry.text)) continue;

    let end = entry.time + MAX_WINDOW_SECONDS;
    const next = sorted[i + 1];
    if (next) end = Math.min(end, next.time);
    if (knownDuration !== null) end = Math.min(end, knownDuration);
    if (end <= entry.time) continue;

    windows.push({
      index: windows.length,
      text: entry.text.trim(),
      start: entry.time,
      end,
    });
  }

  return windows;
}

import { LineWindow } from './karaoke-windows';

export interface VoiceSample {
  time: number;
  dt: number;
  voice: boolean;
}

export interface ScoreResult {
  score: number;
  sungLines: number;
  totalLines: number;
  sung: boolean[];
}

const SUNG_RATIO = 0.35;
const RATIO_EPSILON = 1e-9;

interface Interval {
  start: number;
  end: number;
}

function coveredInWindow(window: LineWindow, samples: VoiceSample[]): number {
  const intervals: Interval[] = [];
  for (const sample of samples) {
    if (!sample.voice) continue;
    if (!Number.isFinite(sample.time) || !Number.isFinite(sample.dt) || sample.dt <= 0) {
      continue;
    }
    const start = Math.max(window.start, sample.time);
    const end = Math.min(window.end, sample.time + sample.dt);
    if (end > start) intervals.push({ start, end });
  }
  if (intervals.length === 0) return 0;
  intervals.sort((a, b) => a.start - b.start || a.end - b.end);

  let covered = 0;
  let current = intervals[0];
  for (let i = 1; i < intervals.length; i++) {
    const next = intervals[i];
    if (next.start > current.end) {
      covered += current.end - current.start;
      current = next;
    } else if (next.end > current.end) {
      current = { start: current.start, end: next.end };
    }
  }
  covered += current.end - current.start;
  return covered;
}

export function scoreSession(
  windows: LineWindow[],
  samples: VoiceSample[],
): ScoreResult {
  const sung = windows.map((window) => {
    const duration = window.end - window.start;
    if (!Number.isFinite(duration) || duration <= 0) return false;
    const covered = coveredInWindow(window, samples);
    return covered + RATIO_EPSILON >= duration * SUNG_RATIO;
  });
  const totalLines = windows.length;
  const sungLines = sung.filter(Boolean).length;
  const score = totalLines === 0 ? 0 : Math.round((100 * sungLines) / totalLines);
  return { score, sungLines, totalLines, sung };
}

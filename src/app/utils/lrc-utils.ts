import { LyricLine } from '../models/song.model';

export function parseLRC(content: string): LyricLine[] {
  const lines = content.split('\n');
  const result: LyricLine[] = [];
  const regex = /\[(\d{2}):(\d{2})[.:](\d{2,3})\](.*)/;
  for (const line of lines) {
    const m = line.match(regex);
    if (m) {
      const min = parseInt(m[1]);
      const sec = parseInt(m[2]);
      const frac = parseInt(m[3].padEnd(3, '0').substring(0, 3));
      const time = min * 60 + sec + frac / 1000;
      const text = m[4].trim();
      if (text) result.push({ time, text });
    }
  }
  return result.sort((a, b) => a.time - b.time);
}

export function formatTime(s: number): string {
  if (!s || !isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}
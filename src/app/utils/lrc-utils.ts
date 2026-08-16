import { LyricLine } from '../models/song.model';

const TIMESTAMP_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseLRC(content: string): LyricLine[] {
  const lines = content.split('\n');
  const result: LyricLine[] = [];
  for (const line of lines) {
    const times: number[] = [];
    TIMESTAMP_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TIMESTAMP_RE.exec(line)) !== null) {
      const min = parseInt(m[1]);
      const sec = parseInt(m[2]);
      const fracRaw = m[3];
      const frac = fracRaw ? parseInt(fracRaw.padEnd(3, '0').substring(0, 3)) : 0;
      times.push(min * 60 + sec + frac / 1000);
    }
    if (times.length === 0) continue;
    const text = line.replace(TIMESTAMP_RE, '').trim();
    if (!text) continue;
    for (const time of times) result.push({ time, text });
  }
  return result.sort((a, b) => a.time - b.time);
}

export function formatTime(s: number): string {
  if (!s || !isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

/** Serializes timed lyrics back into a standard `[mm:ss.xx]text` LRC string. */
export function serializeLRC(lines: LyricLine[]): string {
  return lines
    .slice()
    .sort((a, b) => a.time - b.time)
    .map((line) => {
      const total = Math.max(0, line.time || 0);
      const min = Math.floor(total / 60);
      const sec = Math.floor(total % 60);
      const cs = Math.round((total - Math.floor(total)) * 100);
      const stamp = `[${min.toString().padStart(2, '0')}:${sec
        .toString()
        .padStart(2, '0')}.${cs.toString().padStart(2, '0')}]`;
      return `${stamp}${line.text ?? ''}`;
    })
    .join('\n');
}
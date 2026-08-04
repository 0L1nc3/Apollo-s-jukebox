export interface ParsedFileName {
  artist: string;
  title: string;
}

const AUDIO_EXT = /\.(mp3|flac|aac|ogg|wav|wma|m4a|opus|kar)$/i;

export function extractFromFileName(fileName: string): ParsedFileName | null {
  if (!fileName) return null;
  const base = fileName.replace(AUDIO_EXT, '').replace(/\.[^./\\]+$/, '');
  const sep = base.indexOf('-');
  if (sep <= 0) return null;
  const artist = normalizePart(base.slice(0, sep));
  const title = normalizePart(base.slice(sep + 1));
  if (!artist || !title) return null;
  return { artist, title };
}

function normalizePart(part: string): string {
  return part.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

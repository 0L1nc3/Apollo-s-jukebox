export interface FlacTags {
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  genre?: string;
  duration?: number;
}

function readUTF8(dv: DataView, offset: number, length: number): string {
  const bytes = new Uint8Array(dv.buffer, dv.byteOffset + offset, length);
  return new TextDecoder().decode(bytes);
}

function readUint32LE(dv: DataView, offset: number): number {
  return dv.getUint32(offset, true);
}

export function parseFlacBuffer(buf: ArrayBuffer): FlacTags | null {
  const dv = new DataView(buf);
  const magic = readUTF8(dv, 0, 4);
  if (magic !== 'fLaC') return null;

  let offset = 4;
  let lastBlock = false;
  const tags: Record<string, string> = {};

  while (!lastBlock && offset + 4 < buf.byteLength) {
    const header = dv.getUint8(offset);
    lastBlock = !!(header & 0x80);
    const blockType = header & 0x7f;
    const blockLen = (dv.getUint8(offset + 1) << 16) | (dv.getUint8(offset + 2) << 8) | dv.getUint8(offset + 3);
    offset += 4;

    if (blockType === 0 && blockLen >= 18) {
      const sampleRate = (dv.getUint8(offset + 10) << 12) | (dv.getUint8(offset + 11) << 4) | (dv.getUint8(offset + 12) >> 4);
      const totalSamples = (dv.getUint8(offset + 13) << 24) | (dv.getUint8(offset + 14) << 16) | (dv.getUint8(offset + 15) << 8) | dv.getUint8(offset + 16);
      const bitsPerSample = ((dv.getUint8(offset + 12) & 0x0f) << 4) | (dv.getUint8(offset + 13) >> 4);
      if (sampleRate > 0) {
        (tags as any).__duration = totalSamples / sampleRate;
      }
    }

    if (blockType === 4) {
      let pos = offset;
      const vendorLen = readUint32LE(dv, pos);
      pos += 4 + vendorLen;
      const numTags = readUint32LE(dv, pos);
      pos += 4;
      for (let i = 0; i < numTags; i++) {
        const tagLen = readUint32LE(dv, pos);
        pos += 4;
        const raw = readUTF8(dv, pos, tagLen);
        pos += tagLen;
        const eqIdx = raw.indexOf('=');
        if (eqIdx > 0) {
          const key = raw.substring(0, eqIdx).toUpperCase();
          const val = raw.substring(eqIdx + 1);
          tags[key] = val;
        }
      }
    }

    offset += blockLen;
  }

  const result: FlacTags = {};
  if (tags['TITLE']) result.title = tags['TITLE'];
  if (tags['ARTIST']) result.artist = tags['ARTIST'];
  if (tags['ALBUM']) result.album = tags['ALBUM'];
  if (tags['DATE']) {
    const y = parseInt(tags['DATE']);
    if (!isNaN(y)) result.year = y;
  }
  if (tags['GENRE']) result.genre = tags['GENRE'];
  const dur = (tags as any).__duration;
  if (dur && isFinite(dur)) result.duration = dur;

  if (result.title || result.artist) return result;
  return null;
}

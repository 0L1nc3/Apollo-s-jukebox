export interface FlacPicture {
  mime: string;
  data: Uint8Array;
}

export interface FlacTags {
  title?: string;
  artist?: string;
  album?: string;
  year?: number;
  genre?: string;
  duration?: number;
  picture?: FlacPicture;
}

function readUTF8(dv: DataView, offset: number, length: number): string {
  const bytes = new Uint8Array(dv.buffer, dv.byteOffset + offset, length);
  return new TextDecoder().decode(bytes);
}

function readUint32LE(dv: DataView, offset: number): number {
  return dv.getUint32(offset, true);
}

function readUint32BE(dv: DataView, offset: number): number {
  return dv.getUint32(offset, false);
}

function parsePicture(dv: DataView, start: number, available: number): FlacPicture | null {
  let pos = start;
  const end = start + available;
  if (pos + 4 > end) return null;
  pos += 4; // picture type

  if (pos + 4 > end) return null;
  const mimeLen = readUint32BE(dv, pos);
  pos += 4;
  if (pos + mimeLen > end) return null;
  const mime = readUTF8(dv, pos, mimeLen);
  pos += mimeLen;

  if (pos + 4 > end) return null;
  const descLen = readUint32BE(dv, pos);
  pos += 4;
  if (pos + descLen > end) return null;
  pos += descLen; // description

  if (pos + 16 > end) return null;
  pos += 16; // width, height, color depth, indexed colors

  if (pos + 4 > end) return null;
  const dataLen = readUint32BE(dv, pos);
  pos += 4;
  if (pos + dataLen > end) return null;
  const data = new Uint8Array(dv.buffer, dv.byteOffset + pos, dataLen).slice();
  return { mime, data };
}

export function parseFlacBuffer(buf: ArrayBuffer): FlacTags | null {
  const dv = new DataView(buf);
  const magic = readUTF8(dv, 0, 4);
  if (magic !== 'fLaC') return null;

  let offset = 4;
  let lastBlock = false;
  const tags: Record<string, string> = {};
  let picture: FlacPicture | undefined;

  while (!lastBlock && offset + 4 < buf.byteLength) {
    const header = dv.getUint8(offset);
    lastBlock = !!(header & 0x80);
    const blockType = header & 0x7f;
    const blockLen = (dv.getUint8(offset + 1) << 16) | (dv.getUint8(offset + 2) << 8) | dv.getUint8(offset + 3);
    offset += 4;

    if (blockType === 0 && blockLen >= 18) {
      const sampleRate = (dv.getUint8(offset + 10) << 12) | (dv.getUint8(offset + 11) << 4) | (dv.getUint8(offset + 12) >> 4);
      const totalSamples =
        (dv.getUint8(offset + 13) & 0x0f) * 0x100000000 +
        dv.getUint8(offset + 14) * 0x1000000 +
        dv.getUint8(offset + 15) * 0x10000 +
        dv.getUint8(offset + 16) * 0x100 +
        dv.getUint8(offset + 17);
      const bitsPerSample = ((dv.getUint8(offset + 12) & 0x01) << 4) | (dv.getUint8(offset + 13) >> 4);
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

    if (blockType === 6) {
      picture = parsePicture(dv, offset, Math.min(blockLen, buf.byteLength - offset)) ?? picture;
    }

    offset += blockLen;
  }

  const result: FlacTags = {};
  if (tags['TITLE']) result.title = tags['TITLE'];
  if (tags['ARTIST']) result.artist = tags['ARTIST'];
  else if (tags['ALBUMARTIST']) result.artist = tags['ALBUMARTIST'];
  if (tags['ALBUM']) result.album = tags['ALBUM'];
  if (tags['DATE']) {
    const y = parseInt(tags['DATE']);
    if (!isNaN(y)) result.year = y;
  }
  if (tags['GENRE']) result.genre = tags['GENRE'];
  const dur = (tags as any).__duration;
  if (dur && isFinite(dur)) result.duration = dur;
  if (picture) result.picture = picture;

  if (result.title || result.artist) return result;
  return null;
}

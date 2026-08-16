export interface ScaledImage {
  data: Uint8Array;
  mime: string;
}

export type ImageErrorCode = 'invalid-type' | 'too-large' | 'read-failed';

export class ImageError extends Error {
  readonly code: ImageErrorCode;
  constructor(code: ImageErrorCode) {
    super(code);
    this.code = code;
  }
}

const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MAX_DIMENSION = 1400;
const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  const base64 = dataUrl.slice(comma + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function scaleToBytes(img: HTMLImageElement): ScaledImage {
  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImageError('read-failed');
  ctx.drawImage(img, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return { data: dataUrlToBytes(dataUrl), mime: 'image/jpeg' };
}

/** Reads an image File, validates it and returns a downscaled JPEG as bytes. */
export function readImageFile(file: File): Promise<ScaledImage> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    return Promise.reject(new ImageError('invalid-type'));
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return Promise.reject(new ImageError('too-large'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new ImageError('read-failed'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(scaleToBytes(img));
        } catch {
          reject(new ImageError('read-failed'));
        }
      };
      img.onerror = () => reject(new ImageError('read-failed'));
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

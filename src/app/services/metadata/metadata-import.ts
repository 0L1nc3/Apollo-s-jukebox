import type { IAudioMetadata } from 'music-metadata-browser';

type MusicMetadataLib = {
  parseBuffer: (
    buffer: Uint8Array,
    fileInfo?: { path?: string },
    options?: object,
  ) => Promise<IAudioMetadata>;
  parseBlob: (blob: Blob, options?: object) => Promise<IAudioMetadata>;
};

export type { MusicMetadataLib };

let bufferReady: Promise<void> | null = null;

function ensureBuffer(): Promise<void> {
  if (!bufferReady) {
    bufferReady = (async () => {
      if (typeof (globalThis as { Buffer?: unknown }).Buffer !== 'undefined') {
        return;
      }
      const mod = (await import('buffer')) as { Buffer: unknown };
      (globalThis as { Buffer?: unknown }).Buffer = mod.Buffer;
    })();
  }
  return bufferReady;
}

export async function importMusicMetadata(): Promise<MusicMetadataLib> {
  await ensureBuffer();
  const mmb = (await import('music-metadata-browser')) as unknown as {
    parseBuffer?: MusicMetadataLib['parseBuffer'];
    default?: MusicMetadataLib;
  };
  return (mmb.parseBuffer ? mmb : mmb.default) as MusicMetadataLib;
}

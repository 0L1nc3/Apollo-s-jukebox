import type { IAudioMetadata } from 'music-metadata-browser';

type MusicMetadataLib = {
  parseBuffer: (
    buffer: Uint8Array,
    fileInfo?: { path?: string },
    options?: object,
  ) => Promise<IAudioMetadata>;
  parseBlob: (blob: Blob, options?: object) => Promise<IAudioMetadata>;
};

export async function importMusicMetadata(): Promise<MusicMetadataLib> {
  const mmb = (await import('music-metadata-browser')) as unknown as {
    parseBuffer?: MusicMetadataLib['parseBuffer'];
    default?: MusicMetadataLib;
  };
  return (mmb.parseBuffer ? mmb : mmb.default) as MusicMetadataLib;
}

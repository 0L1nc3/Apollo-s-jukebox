import { MusicMetadataBrowserExtractor } from './music-metadata-browser-extractor';
import type { IAudioMetadata } from 'music-metadata-browser';
import type { MusicMetadataLib } from './metadata-import';

function audioFile(): File {
  return new File([new Uint8Array(64)], 'track.mp3');
}

function libWith(parseBuffer: any, parseBlob: any): MusicMetadataLib {
  return { parseBuffer, parseBlob } as unknown as MusicMetadataLib;
}

const fullMetadata: IAudioMetadata = {
  common: {
    title: 'Title',
    artist: 'Artist',
    album: 'Album',
    year: 1991,
    genre: ['Rock', 'Pop'],
  },
  format: { duration: 213.7 },
  native: {},
  quality: {},
} as unknown as IAudioMetadata;

describe('MusicMetadataBrowserExtractor', () => {
  let extractor: MusicMetadataBrowserExtractor;

  beforeEach(() => {
    extractor = new MusicMetadataBrowserExtractor();
  });

  it('solo atiende archivos de audio', () => {
    expect(extractor.canHandle(audioFile())).toBe(true);
    expect(extractor.canHandle(new File([], 'notas.txt'))).toBe(false);
  });

  it('mapea de parseBuffer', async () => {
    const lib = libWith(
      jasmine.createSpy('parseBuffer').and.resolveTo(fullMetadata),
      jasmine.createSpy('parseBlob'),
    );
    extractor.loadLib = () => Promise.resolve(lib);
    const result = await extractor.extract(audioFile());
    expect(result).toEqual({
      title: 'Title',
      artist: 'Artist',
      album: 'Album',
      year: 1991,
      genre: 'Rock',
      duration: 213.7,
    });
  });

  it('usa albumartist cuando no hay artist', async () => {
    const lib = libWith(
      jasmine.createSpy('parseBuffer').and.resolveTo({
        common: { albumartist: 'Grupo', title: 'T' },
        format: {},
      }),
      jasmine.createSpy('parseBlob'),
    );
    extractor.loadLib = () => Promise.resolve(lib);
    const result = await extractor.extract(audioFile());
    expect(result.artist).toBe('Grupo');
  });

  it('deja genre undefined cuando el array está vacío', async () => {
    const lib = libWith(
      jasmine.createSpy('parseBuffer').and.resolveTo({
        common: { artist: 'A', genre: [] },
        format: {},
      }),
      jasmine.createSpy('parseBlob'),
    );
    extractor.loadLib = () => Promise.resolve(lib);
    const result = await extractor.extract(audioFile());
    expect(result.genre).toBeUndefined();
  });

  it('reintenta con parseBlob si parseBuffer falla', async () => {
    const lib = libWith(
      jasmine.createSpy('parseBuffer').and.throwError('boom'),
      jasmine.createSpy('parseBlob').and.resolveTo(fullMetadata),
    );
    extractor.loadLib = () => Promise.resolve(lib);
    const result = await extractor.extract(audioFile());
    expect(result.title).toBe('Title');
    expect(lib.parseBuffer).toHaveBeenCalled();
    expect(lib.parseBlob).toHaveBeenCalled();
  });
});
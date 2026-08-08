import { CoverArtExtractor } from './cover-art-extractor';
import type { MusicMetadataLib } from './metadata-import';

function audioFile(name = 'song.mp3'): File {
  return new File([new Uint8Array(32)], name);
}

function libWith(overrides: Partial<MusicMetadataLib>): MusicMetadataLib {
  return {
    parseBuffer: jasmine.createSpy('parseBuffer'),
    parseBlob: jasmine.createSpy('parseBlob'),
    ...overrides,
  } as MusicMetadataLib;
}

describe('CoverArtExtractor', () => {
  let extractor: CoverArtExtractor;

  beforeEach(() => {
    extractor = new CoverArtExtractor();
  });

  it('solo atiende extensiones de audio', () => {
    expect(extractor.canHandle(audioFile('a.mp3'))).toBe(true);
    expect(extractor.canHandle(audioFile('a.flac'))).toBe(true);
    expect(extractor.canHandle(audioFile('notas.txt'))).toBe(false);
    expect(extractor.canHandle(audioFile('imagen.png'))).toBe(false);
  });

  it('devuelve coverUrl blob cuando hay portada', async () => {
    const lib = libWith({
      parseBuffer: jasmine.createSpy('parseBuffer').and.resolveTo({
        common: { picture: [{ data: new Uint8Array([137, 80, 78, 71]) }] },
        format: {},
      }),
    });
    extractor.loadLib = () => Promise.resolve(lib);
    const result = await extractor.extract(audioFile());
    expect(result.coverUrl).toMatch(/^blob:/);
  });

  it('devuelve vacío cuando no hay picture', async () => {
    const lib = libWith({
      parseBuffer: jasmine.createSpy('parseBuffer').and.resolveTo({
        common: {},
        format: {},
      }),
    });
    extractor.loadLib = () => Promise.resolve(lib);
    expect(await extractor.extract(audioFile())).toEqual({});
  });

  it('reintenta con parseBlob cuando slice y archivo completo fallan', async () => {
    const lib = libWith({
      parseBuffer: jasmine.createSpy('parseBuffer').and.throwError('parse failed'),
      parseBlob: jasmine.createSpy('parseBlob').and.resolveTo({
        common: { picture: [{ data: new Uint8Array([1, 2, 3]) }] },
        format: {},
      }),
    });
    extractor.loadLib = () => Promise.resolve(lib);
    const result = await extractor.extract(audioFile('cover.flac'));
    expect(result.coverUrl).toMatch(/^blob:/);
    expect(lib.parseBuffer).toHaveBeenCalledTimes(2);
    expect(lib.parseBlob).toHaveBeenCalled();
  });

  it('vuelve vacío si ninguna estrategia da portada', async () => {
    const lib = libWith({
      parseBuffer: jasmine.createSpy('parseBuffer').and.throwError('unparsable'),
      parseBlob: jasmine
        .createSpy('parseBlob')
        .and.throwError('unparsable'),
    });
    extractor.loadLib = () => Promise.resolve(lib);
    expect(await extractor.extract(audioFile())).toEqual({});
  });
});
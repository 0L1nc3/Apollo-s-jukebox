import { extractFromFileName } from './filename-parse';

describe('extractFromFileName', () => {
  it('splits artist and title on the first dash', () => {
    expect(extractFromFileName('Queen - Bohemian Rhapsody.mp3')).toEqual({
      artist: 'Queen',
      title: 'Bohemian Rhapsody',
    });
  });

  it('converts underscores to spaces', () => {
    expect(extractFromFileName('AC_DC - Thunderstruck.flac')).toEqual({
      artist: 'AC DC',
      title: 'Thunderstruck',
    });
  });

  it('normalizes repeated spaces', () => {
    expect(extractFromFileName('  A   -    B  .mp3')).toEqual({
      artist: 'A',
      title: 'B',
    });
  });

  it('strips the audio extension', () => {
    expect(extractFromFileName('A - B.wav')).toEqual({ artist: 'A', title: 'B' });
    expect(extractFromFileName('A - B.KAR')).toEqual({ artist: 'A', title: 'B' });
  });

  it('keeps remaining dashes in the title', () => {
    expect(extractFromFileName('A - B - C.mp3')).toEqual({
      artist: 'A',
      title: 'B - C',
    });
  });

  it('returns null without a separator dash', () => {
    expect(extractFromFileName('SoloTitulo.mp3')).toBeNull();
  });

  it('returns null if the dash is at the start', () => {
    expect(extractFromFileName('- Titulo.mp3')).toBeNull();
  });

  it('returns null if artist or title is missing', () => {
    expect(extractFromFileName('Artista - .mp3')).toBeNull();
    expect(extractFromFileName(' - Titulo.mp3')).toBeNull();
  });

  it('returns null for an empty name', () => {
    expect(extractFromFileName('')).toBeNull();
    expect(extractFromFileName(undefined as unknown as string)).toBeNull();
  });
});

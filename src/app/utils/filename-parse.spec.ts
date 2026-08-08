import { extractFromFileName } from './filename-parse';

describe('extractFromFileName', () => {
  it('separa artista y título por el primer guion', () => {
    expect(extractFromFileName('Queen - Bohemian Rhapsody.mp3')).toEqual({
      artist: 'Queen',
      title: 'Bohemian Rhapsody',
    });
  });

  it('convierte barras bajas en espacios', () => {
    expect(extractFromFileName('AC_DC - Thunderstruck.flac')).toEqual({
      artist: 'AC DC',
      title: 'Thunderstruck',
    });
  });

  it('normaliza espacios repetidos', () => {
    expect(extractFromFileName('  A   -    B  .mp3')).toEqual({
      artist: 'A',
      title: 'B',
    });
  });

  it('recorta la extensión de audio', () => {
    expect(extractFromFileName('A - B.wav')).toEqual({ artist: 'A', title: 'B' });
    expect(extractFromFileName('A - B.KAR')).toEqual({ artist: 'A', title: 'B' });
  });

  it('mantiene el resto de guiones en el título', () => {
    expect(extractFromFileName('A - B - C.mp3')).toEqual({
      artist: 'A',
      title: 'B - C',
    });
  });

  it('devuelve null sin guion separador', () => {
    expect(extractFromFileName('SoloTitulo.mp3')).toBeNull();
  });

  it('devuelve null si el guion está al inicio', () => {
    expect(extractFromFileName('- Titulo.mp3')).toBeNull();
  });

  it('devuelve null si falta artista o título', () => {
    expect(extractFromFileName('Artista - .mp3')).toBeNull();
    expect(extractFromFileName(' - Titulo.mp3')).toBeNull();
  });

  it('devuelve null para un nombre vacío', () => {
    expect(extractFromFileName('')).toBeNull();
    expect(extractFromFileName(undefined as unknown as string)).toBeNull();
  });
});
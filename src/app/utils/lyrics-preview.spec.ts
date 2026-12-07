import { previewLines } from './lyrics-preview';

describe('previewLines', () => {
  it('devuelve líneas limpias unidas', () => {
    expect(previewLines('  hello \n\n world \n!', 3, 160)).toBe('hello\nworld\n!');
  });

  it('limita cantidad de líneas', () => {
    expect(previewLines('a\nb\nc\nd', 2, 160)).toBe('a\nb');
  });

  it('recorta por longitud máxima', () => {
    expect(previewLines('abcdefghij', 3, 5)).toBe('abcde…');
  });

  it('devuelve vacío para texto vacío', () => {
    expect(previewLines('  \n  ')).toBe('');
  });
});

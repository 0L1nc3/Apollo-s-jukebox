import {
  READABLE_DARK,
  READABLE_LIGHT,
  contrastRatioOf,
  minContrastOf,
  parseHexToRgb,
  readableTextColor,
  wcagLuminanceOf,
} from './contrast.util';

describe('Contrast util', () => {
  describe('parseHexToRgb', () => {
    it('convierte hex a rgb', () => {
      expect(parseHexToRgb('#112233')).toEqual({ r: 17, g: 34, b: 51 });
      expect(parseHexToRgb('ff0000')).toEqual({ r: 255, g: 0, b: 0 });
    });

    it('devuelve negro para valores inválidos', () => {
      expect(parseHexToRgb('rojo')).toEqual({ r: 0, g: 0, b: 0 });
    });
  });

  it('contaste del blanco sobre negro supera el umbral', () => {
    expect(contrastRatioOf('#ffffff', '#000000')).toBeGreaterThanOrEqual(21);
  });

  it('la luminancia del negro es 0 y del blanco es 1', () => {
    expect(wcagLuminanceOf('#000000')).toBe(0);
    expect(wcagLuminanceOf('#ffffff')).toBe(1);
  });

  it('minContrastOf toma el peor fondo', () => {
    expect(minContrastOf('#ffffff', ['#000000', '#ffffff'])).toBeCloseTo(1, 1);
  });

  it('mantiene el texto preferido cuando tiene contraste suficiente', () => {
    expect(readableTextColor(['#000000'], '#ffffff')).toBe('#ffffff');
    expect(readableTextColor(['#ffffff'], '#141418')).toBe('#141418');
  });

  it('elige el polaridad legible cuando el texto no contrasta', () => {
    expect(readableTextColor(['#ffffff'], '#eeeeee')).toBe(READABLE_DARK);
    expect(readableTextColor(['#000000'], '#111111')).toBe(READABLE_LIGHT);
  });
});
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
    it('converts hex to rgb', () => {
      expect(parseHexToRgb('#112233')).toEqual({ r: 17, g: 34, b: 51 });
      expect(parseHexToRgb('ff0000')).toEqual({ r: 255, g: 0, b: 0 });
    });

    it('returns black for invalid values', () => {
      expect(parseHexToRgb('rojo')).toEqual({ r: 0, g: 0, b: 0 });
    });
  });

  it('white-on-black contrast exceeds the threshold', () => {
    expect(contrastRatioOf('#ffffff', '#000000')).toBeGreaterThanOrEqual(21);
  });

  it('black luminance is 0 and white luminance is 1', () => {
    expect(wcagLuminanceOf('#000000')).toBe(0);
    expect(wcagLuminanceOf('#ffffff')).toBe(1);
  });

  it('minContrastOf takes the worst background', () => {
    expect(minContrastOf('#ffffff', ['#000000', '#ffffff'])).toBeCloseTo(1, 1);
  });

  it('keeps the preferred text color when it has enough contrast', () => {
    expect(readableTextColor(['#000000'], '#ffffff')).toBe('#ffffff');
    expect(readableTextColor(['#ffffff'], '#141418')).toBe('#141418');
  });

  it('picks the readable polarity when the text lacks contrast', () => {
    expect(readableTextColor(['#ffffff'], '#eeeeee')).toBe(READABLE_DARK);
    expect(readableTextColor(['#000000'], '#111111')).toBe(READABLE_LIGHT);
  });
});

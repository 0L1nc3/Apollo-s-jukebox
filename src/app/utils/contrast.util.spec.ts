import {
  READABLE_DARK,
  READABLE_LIGHT,
  contrastRatioOf,
  minContrastOf,
  mixHexColors,
  parseHexToRgb,
  readableTextColor,
  readableTone,
  rgbToHex,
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

  it('round-trips rgb and hex values', () => {
    expect(rgbToHex({ r: 1, g: 2, b: 255 })).toBe('#0102ff');
    expect(rgbToHex({ r: -5, g: 300, b: 12.4 })).toBe('#00ff0c');
  });

  it('mixes two hex colors with clamping', () => {
    expect(mixHexColors('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHexColors('#000000', '#ffffff', -1)).toBe('#000000');
    expect(mixHexColors('#000000', '#ffffff', 2)).toBe('#ffffff');
  });

  it('white-on-black contrast exceeds the threshold', () => {
    expect(contrastRatioOf('#ffffff', '#000000')).toBeGreaterThanOrEqual(21);
  });

  it('black luminance is 0 and white luminance is 1', () => {
    expect(wcagLuminanceOf('#000000')).toBe(0);
    expect(wcagLuminanceOf('#ffffff')).toBe(1);
  });

  it('minContrastOf takes the worst background and handles empty input', () => {
    expect(minContrastOf('#ffffff', ['#000000', '#ffffff'])).toBeCloseTo(1, 1);
    expect(minContrastOf('#ffffff', [])).toBe(0);
  });

  it('keeps the preferred text color when it has enough contrast', () => {
    expect(readableTextColor(['#000000'], '#ffffff')).toBe('#ffffff');
    expect(readableTextColor(['#ffffff'], '#141418')).toBe('#141418');
  });

  it('picks the readable polarity when the text lacks contrast', () => {
    expect(readableTextColor(['#ffffff'], '#eeeeee')).toBe(READABLE_DARK);
    expect(readableTextColor(['#000000'], '#111111')).toBe(READABLE_LIGHT);
  });

  it('uses pure black when a mid-tone backdrop needs the extra contrast', () => {
    expect(readableTextColor(['#777777'], '#808080', 4.5)).toBe('#000000');
  });

  it('readableTone preserves contrast while dimming toward the opposite polarity', () => {
    const backdrops = ['#111111'];
    expect(readableTone(backdrops, '#ffffff', 0)).toBe('#ffffff');
    const dimmed = readableTone(backdrops, '#ffffff', 1, 4.5);
    expect(dimmed).not.toBe('#ffffff');
    expect(minContrastOf(dimmed, backdrops)).toBeGreaterThanOrEqual(4.5);

    const lightBackdrop = readableTone(['#ffffff'], '#111111', 1, 4.5);
    expect(lightBackdrop).not.toBe('#111111');
    expect(minContrastOf(lightBackdrop, ['#ffffff'])).toBeGreaterThanOrEqual(4.5);
  });

  it('readableTone keeps the base color when dimming would break contrast', () => {
    const backdrops = ['#767676'];
    const base = readableTextColor(backdrops, '#ffffff', 4.5);
    expect(readableTone(backdrops, '#ffffff', 1, 4.5)).toBe(base);
  });
});

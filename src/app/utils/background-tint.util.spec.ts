import {
  parseSurfaceTint,
  translucentValue,
} from './background-tint.util';

describe('background-tint util', () => {
  it('parses a 6-digit hex', () => {
    expect(parseSurfaceTint('#0a0a0a')).toEqual({ kind: 'solid', rgb: '10, 10, 10' });
  });

  it('parses a 3-digit hex', () => {
    expect(parseSurfaceTint('#fff')).toEqual({ kind: 'solid', rgb: '255, 255, 255' });
  });

  it('parses a two-stop gradient', () => {
    expect(parseSurfaceTint('linear-gradient(135deg, #f5f5f7, #d6133a)')).toEqual({
      kind: 'gradient',
      from: '245, 245, 247',
      to: '214, 19, 58',
    });
  });

  it('parses an rgb() value', () => {
    expect(parseSurfaceTint('rgb(10, 20, 30)')).toEqual({
      kind: 'solid',
      rgb: '10, 20, 30',
    });
  });

  it('returns null for invalid values', () => {
    expect(parseSurfaceTint('')).toBeNull();
    expect(parseSurfaceTint('banana')).toBeNull();
    expect(parseSurfaceTint('linear-gradient(90deg, #fff, #000)')).toBeNull();
  });

  it('composes a translucent solid value', () => {
    expect(translucentValue({ kind: 'solid', rgb: '10, 20, 30' }, 0.74)).toBe(
      'rgba(10, 20, 30, 0.74)',
    );
  });

  it('composes a translucent gradient value', () => {
    const value = translucentValue(
      { kind: 'gradient', from: '1, 2, 3', to: '4, 5, 6' },
      0.4,
    );
    expect(value).toBe(
      'linear-gradient(135deg, rgba(1, 2, 3, 0.4), rgba(4, 5, 6, 0.4))',
    );
  });
});

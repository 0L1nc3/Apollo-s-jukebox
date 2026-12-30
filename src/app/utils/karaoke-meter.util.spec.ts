import { clampLevel } from './karaoke-meter.util';

describe('clampLevel', () => {
  it('keeps levels inside 0..1', () => {
    expect(clampLevel(0)).toBe(0);
    expect(clampLevel(0.4)).toBe(0.4);
    expect(clampLevel(1)).toBe(1);
  });

  it('clamps values outside 0..1', () => {
    expect(clampLevel(-0.5)).toBe(0);
    expect(clampLevel(1.5)).toBe(1);
  });

  it('maps non-finite values to 0', () => {
    expect(clampLevel(Number.NaN)).toBe(0);
    expect(clampLevel(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clampLevel(Number.NEGATIVE_INFINITY)).toBe(0);
  });
});

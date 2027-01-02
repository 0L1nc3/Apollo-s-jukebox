import {
  clampSeekValue,
  isSeekKey,
  keyboardSeekTarget,
  normalizeTime,
  timeFromPointer,
} from './seek-bar.util';

describe('seek-bar utilities', () => {
  it('normalizes non-positive and non-finite times to 0', () => {
    expect(normalizeTime(12.5)).toBe(12.5);
    expect(normalizeTime(0)).toBe(0);
    expect(normalizeTime(-1)).toBe(0);
    expect(normalizeTime(Number.NaN)).toBe(0);
    expect(normalizeTime(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('clamps seek values inside 0..duration', () => {
    expect(clampSeekValue(5, 10)).toBe(5);
    expect(clampSeekValue(-2, 10)).toBe(0);
    expect(clampSeekValue(15, 10)).toBe(10);
    expect(clampSeekValue(5, 0)).toBe(0);
    expect(clampSeekValue(Number.NaN, 10)).toBe(0);
    expect(clampSeekValue(5, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('maps pointer positions to clamped times', () => {
    expect(timeFromPointer(100, 0, 200, 100)).toBe(50);
    expect(timeFromPointer(0, 0, 200, 100)).toBe(0);
    expect(timeFromPointer(300, 0, 200, 100)).toBe(100);
    expect(timeFromPointer(50, 50, 200, 80)).toBe(0);
  });

  it('rejects invalid pointer geometry or duration', () => {
    expect(timeFromPointer(Number.NaN, 0, 200, 100)).toBeNull();
    expect(timeFromPointer(10, Number.NaN, 200, 100)).toBeNull();
    expect(timeFromPointer(10, 0, Number.NaN, 100)).toBeNull();
    expect(timeFromPointer(10, 0, 0, 100)).toBeNull();
    expect(timeFromPointer(10, 0, 200, Number.NaN)).toBeNull();
    expect(timeFromPointer(10, 0, 200, 0)).toBeNull();
  });

  it('recognizes only the supported seek keys', () => {
    expect(isSeekKey('ArrowLeft')).toBeTrue();
    expect(isSeekKey('ArrowRight')).toBeTrue();
    expect(isSeekKey('Home')).toBeTrue();
    expect(isSeekKey('End')).toBeTrue();
    expect(isSeekKey('Enter')).toBeFalse();
    expect(isSeekKey(' ')).toBeFalse();
  });

  it('computes keyboard targets and respects bounds', () => {
    expect(keyboardSeekTarget('ArrowLeft', 10, 30)).toBe(5);
    expect(keyboardSeekTarget('ArrowRight', 10, 30)).toBe(15);
    expect(keyboardSeekTarget('ArrowLeft', 2, 30)).toBe(0);
    expect(keyboardSeekTarget('ArrowRight', 28, 30)).toBe(30);
    expect(keyboardSeekTarget('Home', 12, 30)).toBe(0);
    expect(keyboardSeekTarget('End', 12, 30)).toBe(30);
  });

  it('returns null for unsupported keys or zero duration', () => {
    expect(keyboardSeekTarget('Enter', 10, 30)).toBeNull();
    expect(keyboardSeekTarget('ArrowLeft', 10, 0)).toBeNull();
    expect(keyboardSeekTarget('End', 10, Number.NaN)).toBeNull();
  });
});

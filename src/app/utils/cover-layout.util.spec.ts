import {
  clampCoverHeight,
  COVER_DEFAULT_PERCENT,
  COMPONENT_MIN_PERCENT,
} from './cover-layout.util';

describe('CoverLayout util', () => {
  it('respects the default value', () => {
    expect(COVER_DEFAULT_PERCENT).toBe(60);
  });

  it('keeps valid values', () => {
    expect(clampCoverHeight(60)).toBe(60);
    expect(clampCoverHeight(40)).toBe(40);
  });

  it('clamps the upper bound to 75%', () => {
    expect(clampCoverHeight(90)).toBe(75);
  });

  it('clamps the minimum to 25%', () => {
    expect(clampCoverHeight(0)).toBe(COMPONENT_MIN_PERCENT);
    expect(clampCoverHeight(-10)).toBe(COMPONENT_MIN_PERCENT);
  });
});

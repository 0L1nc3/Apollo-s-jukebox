import {
  clampCoverHeight,
  COVER_DEFAULT_PERCENT,
  COMPONENT_MIN_PERCENT,
} from './cover-layout.util';

describe('CoverLayout util', () => {
  it('respeta el valor por defecto', () => {
    expect(COVER_DEFAULT_PERCENT).toBe(60);
  });

  it('mantiene valores válidos', () => {
    expect(clampCoverHeight(60)).toBe(60);
    expect(clampCoverHeight(40)).toBe(40);
  });

  it('acerca el límite superior al 75%', () => {
    expect(clampCoverHeight(90)).toBe(75);
  });

  it('clampa el mínimo al 25%', () => {
    expect(clampCoverHeight(0)).toBe(COMPONENT_MIN_PERCENT);
    expect(clampCoverHeight(-10)).toBe(COMPONENT_MIN_PERCENT);
  });
});
export const COVER_DEFAULT_PERCENT = 60;
export const COMPONENT_MIN_PERCENT = 25;

export function clampCoverHeight(pct: number): number {
  return Math.min(
    100 - COMPONENT_MIN_PERCENT,
    Math.max(COMPONENT_MIN_PERCENT, pct),
  );
}
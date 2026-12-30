export const SEEK_STEP_SECONDS = 5;

export function normalizeTime(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function clampSeekValue(value: number, duration: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(duration, Math.max(0, value));
}

export function timeFromPointer(
  clientX: number,
  left: number,
  width: number,
  duration: number,
): number | null {
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(left) ||
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isFinite(duration) ||
    duration <= 0
  ) {
    return null;
  }
  return clampSeekValue(((clientX - left) / width) * duration, duration);
}

export function isSeekKey(key: string): boolean {
  return key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End';
}

export function keyboardSeekTarget(
  key: string,
  current: number,
  duration: number,
): number | null {
  if (!Number.isFinite(duration) || duration <= 0) return null;
  const base = clampSeekValue(current, duration);
  switch (key) {
    case 'ArrowLeft':
      return clampSeekValue(base - SEEK_STEP_SECONDS, duration);
    case 'ArrowRight':
      return clampSeekValue(base + SEEK_STEP_SECONDS, duration);
    case 'Home':
      return 0;
    case 'End':
      return duration;
    default:
      return null;
  }
}

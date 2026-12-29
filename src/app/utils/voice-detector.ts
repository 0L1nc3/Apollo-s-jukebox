const MIN_THRESHOLD = 0.02;
const THRESHOLD_FACTOR = 2.5;
const RELEASE_FACTOR = 0.7;

export function rms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const value = samples[i];
    sum += value * value;
  }
  return Math.sqrt(sum / samples.length);
}

export function voiceThreshold(calibration: number[]): number {
  if (calibration.length === 0) return MIN_THRESHOLD;
  const sorted = calibration.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Math.max(median * THRESHOLD_FACTOR, MIN_THRESHOLD);
}

export function isVoice(
  level: number,
  threshold: number,
  wasVoice: boolean,
): boolean {
  return wasVoice ? level >= threshold * RELEASE_FACTOR : level >= threshold;
}

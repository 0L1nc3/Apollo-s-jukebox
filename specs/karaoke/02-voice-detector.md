# 02. Voice detector

## File
`src/app/utils/voice-detector.ts` (+ spec). Pure, no Web Audio.

## Contract
```ts
export function rms(samples: Float32Array): number;
export function voiceThreshold(calibration: number[]): number;
export function isVoice(level: number, threshold: number, wasVoice: boolean): boolean;
```

## Rules
- `rms` of an empty buffer is 0.
- Threshold = `max(median(calibration) * 2.5, 0.02)`; with no samples, 0.02.
- For an even number of calibration samples the median is the average of the two middle
  sorted values; the input array is not mutated.
- Hysteresis: enters with `level >= threshold`, remains active while
  `level >= threshold * 0.7`, and leaves only with `level < threshold * 0.7`.

## Required tests
| Case | Expected |
|---|---|
| silence | `rms` 0, no voice |
| constant 0.5 signal | `rms` 0.5 |
| calibration with an isolated peak | threshold barely changes |
| nearly silent calibration | threshold 0.02 |
| level between 0.7x and 1x | preserves previous state |

# 03. Scoring

## File
`src/app/utils/karaoke-scoring.ts` (+ spec). Pure. Uses `LineWindow` from `karaoke-windows.ts`.

## Contract
```ts
export interface VoiceSample { time: number; dt: number; voice: boolean; }
export interface ScoreResult { score: number; sungLines: number; totalLines: number; sung: boolean[]; }
export function scoreSession(windows: LineWindow[], samples: VoiceSample[]): ScoreResult;
```

## Rules
- Each sample covers `[time, time + dt)`. Only samples with `voice === true`, a finite
  `time`, and a finite positive `dt` contribute; they are clipped to each window.
- Sung line: time with voice inside the window >= 35% of its duration (D2). The
  comparison uses a `1e-9` tolerance so exactly 35% counts.
- Seeking back does not double-count: count the union of voice intervals.
- Samples may arrive unsorted and overlap; merge their intervals before measuring.
- `sung` preserves the input window order. A window with non-positive or non-finite
  duration is never sung but still counts in `totalLines`.
- `score = round(100 * sungLines / totalLines)`; with no lines, 0.

## Required tests
| Case | Expected |
|---|---|
| **all silence** | 0 (main failure of the previous attempt) |
| continuous voice through the whole song | 100 |
| voice in 1 of 2 lines | 50 |
| exactly 35% / 34% | sung / not sung |
| same segment repeated 5 times | does not exceed its real duration |
| voice only outside the windows | 0 |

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
- Each sample covers `[time, time + dt)`.
- Sung line: time with voice inside the window >= 35% of its duration (D2).
- Seeking back does not double-count: count the union of voice intervals.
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

# 00. Playback clock

## Goal
Give the session an accurate playback reading without changing `IAudioPlayer` (so its stubs do not break).

## Files
`interfaces/playback-clock.interface.ts`, token `PLAYBACK_CLOCK` in `tokens.ts`,
`{ provide: PLAYBACK_CLOCK, useExisting: AudioService }` in `app.config.ts`, `services/audio.service.ts`.

## Contract
```ts
export interface PlaybackSnapshot {
  songId: string | null; time: number; duration: number; playing: boolean; ended: boolean;
}
export interface IPlaybackClock {
  snapshot(): PlaybackSnapshot;
  setAutoAdvance(enabled: boolean): void;
}
```

## Rules
- `time`, `duration`, `playing`, `ended` are read live from `audioEl`, not from the `BehaviorSubject`s.
- `playing` is `!audioEl.paused && !audioEl.ended`.
- `songId` is assigned at the **start** of `load()`, before the first `await`. While loading: `playing: false`, `time: 0`, `duration: 0`, `ended: false`.
- If `resolveFile()` fails, `songId` returns to `null` and loading ends.
- Stale `load()` continuations (a newer load started during `resolveFile()`) are discarded with a generation guard.
- Non-finite `duration` -> 0.
- With auto-advance disabled, `onEnded()` does not consume the manual queue, advance, or repeat (`loop-one`):
  sets `isPlaying$` to `false`, stops analysis and returns. Enabled, it behaves as today.

## Required tests (`audio.service.spec.ts`)
| Case | Expected |
|---|---|
| no song | `songId: null`, all 0 / false |
| playing, `currentTime` changes without `timeupdate` | `time` updated |
| song change before the file resolves | new `songId`, `playing: false`, `time: 0` |
| duration `NaN` | 0 |
| end with auto-advance off, with manual queue and with `loop-one` | does not load or repeat; queue intact |
| auto-advance re-enabled | current behavior |

## Do not touch
Queue order, Media Session, analyzer.

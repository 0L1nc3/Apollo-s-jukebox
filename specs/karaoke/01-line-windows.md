# 01. Line windows

## File
`src/app/utils/karaoke-windows.ts` (+ spec). Pure function, no Angular.

## Contract
```ts
export interface LineWindow { index: number; text: string; start: number; end: number; }
export function buildLineWindows(lines: LyricLine[], duration: number): LineWindow[];
```

## Rules
- Sort by `time` without mutating the input; entries with non-finite `time` are ignored.
- `LyricLine` is `{ time: number; text: string }`, `time` in seconds.
- `end` = min(start + 8 s, time of the next entry, known duration). The last one ends at
  the known duration, capped at 8 s.
- No window lasts longer than 8 s. `parseLRC` drops empty lines, so this cap is what
  prevents an interlude from extending the previous line.
- Lines with `time >= duration` (known duration) do not generate a window. A duration is
  known only when it is finite and `> 0`.
- Entries with empty text (after trimming) or only `♪` do not generate a window, but the
  next entry boundary still closes the previous window.
- If `duration` is non-finite or 0, the last line lasts 8 s and no line is filtered by
  duration.
- Discard windows with `end <= start`. With entries at the same time only the last one
  survives; earlier ones have zero duration and are discarded.
- `index` is the 0-based position in the returned window array.

## Required tests
| Case | Expected |
|---|---|
| empty list | `[]` |
| unordered lines | sorted; input untouched |
| empty line or `♪` | closes the previous one and generates no window |
| line after duration | discarded |
| 30 s gap | 8 s window |
| last line, duration 0 or `NaN` | `start + 8` |
| two lines with the same time | no zero-duration windows |

# 01. Line windows

## File
`src/app/utils/karaoke-windows.ts` (+ spec). Pure function, no Angular.

## Contract
```ts
export interface LineWindow { index: number; text: string; start: number; end: number; }
export function buildLineWindows(lines: LyricLine[], duration: number): LineWindow[];
```

## Rules
- Sort by `time` without mutating the input.
- `LyricLine` is `{ time: number; text: string }`, `time` in seconds.
- `end` = time of the next entry; the last one ends at `duration`.
- No window lasts longer than 8 s. `parseLRC` drops empty lines, so this cap is what
  prevents an interlude from extending the previous line.
- Lines with `time >= duration` (known duration) do not generate a window.
- Entries without text or only `♪` do not generate a window.
- If `duration` is non-finite or 0, the last line lasts 8 s.
- Discard windows with `end <= start`.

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

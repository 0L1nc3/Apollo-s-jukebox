# Feature: Karaoke

## What it is
In the right panel of the player, next to the visualizer: the user enables the microphone, sings a song
with synchronized lyrics, and sees sung lines and the score when finished.

## What the score measures (and what it does not)
**On-time participation**: whether there was voice while each line played. **It does not measure pitch** (LRC has no melody).

## Baseline (main 813eaa8, 2026-12-29)
- There is no karaoke code in `main` or `develop`.
- `npm run build` OK; initial bundle 534.82 kB (warning at 600 kB).
- `npm run test:ci`: 523/523. Statements 88.90, **branches 80.04**, functions 86.65, lines 91.29.
- Branch headroom is almost zero: new code must have >= 90% branches or the global gate fails.

## Code facts that shape the design
- `currentTime$` comes from `timeupdate` (a few times per second): it is not suitable for sampling voice (spec 00).
- `currentSong$` emits once `play()` has resolved, and re-emits the same song after reading metadata. Compare by `id`.
- When a song ends, `AudioService` auto-advances (spec 00 allows holding it).
- Lyrics arrive asynchronously and mutate `song.lrcTimings` without emitting events.
- `parseLRC` drops empty lines: there are no interlude markers.
- Lyric sources: embedded tags and online providers. There is no manual `.lrc` upload in the UI.

## Decisions (change them here before implementing)
| # | Decision | Value |
|---|---|---|
| D1 | Score unit | Lyric line with text |
| D2 | Sung line | Voice during >= 35% of its window |
| D3 | Denominator | All lines, even if the session ends early |
| D4 | Session end | Song end, song change, Finish button |
| D5 | Location | Visualizer / Karaoke switch in `panel-viz`; lyrics stay visible |
| D6 | Microphone audio | Never recorded, stored, or sent |
| D7 | Echo | `echoCancellation` and a "use headphones" notice; with speakers the score may inflate |
| D8 | New dependencies | None |
| D9 | During the session | Do not move to the next song when it ends |

## Out of scope
Pitch, removing vocals from the track, recording, ranking, history, lyric offset adjustment.

## Order and status
No PR is created until all specs in the directory are finished; a spec is not started until its dependencies are green.
When a spec is finished, it is kept in English and a confirmation commit is made together with that spec's changes.

| Spec | Deliverable | Depends on | Status |
|---|---|---|---|
| 00 | Playback clock | - | [x] |
| 01 | Line windows | - | [x] |
| 02 | Voice detector | - | [x] |
| 03 | Scoring | 01 | [x] |
| 04 | Microphone | - | [x] |
| 05 | Session | 00, 02, 03, 04 | [x] |
| 06 | Panel | 05 | [x] |
| 07 | Result | 06 | [x] |
| 08 | Live feedback and real test | 07 | [x] |

Spec 08 automated tests are complete. The manual checklist in `08-live-feedback.md` remains pending until a person verifies it on the deployment.

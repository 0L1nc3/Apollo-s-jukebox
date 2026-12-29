# 05. Karaoke session

## Files
`interfaces/karaoke-session.interface.ts`, token `KARAOKE_SESSION`, `services/karaoke-session.service.ts`,
binding in `app.config.ts`. Uses `MIC_INPUT`, `PLAYBACK_CLOCK`, `AUDIO_PLAYER` (`togglePlay`, `seek`,
`currentSong$`) and the functions from 01 to 03.

## States
```
idle -> calibrating -> singing <-> paused
                          |          |
                          +-> finished -> idle
calibrating -> idle (cancel or song change)      microphone failure -> idle + error
```

## Contract
Read-only signals `state`, `error`, `level`, `progress` (`{ sung, total }`), `result`.
Methods `canStart()`, `start()`, `finish()`, `cancel()`, `dismiss()`.
`result` is `ScoreResult & { title: string; artist: string }`.

## Rules
- `canStart()`: there is a song and `buildLineWindows` of its `lrcTimings` is not empty. It is a method,
  not a `computed`, because lyrics mutate the object without notifying.
- `start()` only from `idle` and if `canStart()`. Order: microphone, `setAutoAdvance(false)`, pause, calibrate 1 s,
  `seek(0)`, play.
- Save the song and windows when starting; changing lyrics later does not alter the session.
- A 50 ms interval **in the service** reads `clock.snapshot()` and `mic.level()`.
- Valid sample: `singing`, same `songId`, `playing`, and `0 < time - previousTime <= 0.5`; `dt` is that difference.
- `!playing && !ended` -> `paused`; returns to `singing` when playing resumes.
- End: `finish()`, `ended`, or a different `songId`. A single result, with the original song.
- Every exit (`finished`, `cancel`, error, destroy): `mic.stop()`, clear the interval, `setAutoAdvance(true)`.
- `cancel` during a pending permission: start nothing when permission arrives.

## Required tests (stubs in the tokens, `fakeAsync`)
| Case | Expected |
|---|---|
| permission denied | `idle`, `error = 'denied'`, does not touch the player |
| no synced lyrics | `canStart` false, does not open the microphone |
| full flow with voice / in silence | 100 / 0 |
| pause and resume | pause does not count |
| time jump forward and backward | no extra score |
| song change in `singing` / in `calibrating` | result for the previous song / `idle` with no result |
| `ended` | a single result |
| every exit | microphone closed and auto-advance restored |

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
Read-only signals `state`, `error`, `level`, `voice`, `progress` (`{ sung, total }`), `result`.
Methods `canStart()`, `start()`, `finish()`, `cancel()`, `dismiss()`.
`result` is `ScoreResult & { title: string; artist: string }`.
`voice` is the calibrated hysteresis state exposed for live feedback (spec 08).

## Rules
- `canStart()`: there is a song with non-empty `buildLineWindows` of its `lrcTimings`, and the
  playback clock's `songId` matches that song (prevents starting during another song's load).
  It is a method, not a `computed`, because lyrics mutate the object without notifying.
  Duration comes from the clock when valid, otherwise from `song.duration`, otherwise 0.
- `start()` only from `idle` and if `canStart()`. Order: microphone, `setAutoAdvance(false)`, pause
  only if currently playing, calibrate 1 s, `seek(0)`, play only if not already playing.
- Calibration is 20 ticks of the 50 ms interval after permission is granted; its samples feed
  `voiceThreshold`. The interval does not run while permission is pending.
- Save the song and windows when starting; changing lyrics later does not alter the session.
- A 50 ms interval **in the service** reads `clock.snapshot()` and `mic.level()`.
- Valid sample: `singing`, same `songId`, `playing`, and `0 < time - previousTime <= 0.5`; `dt` is that difference
  and the sample interval is `[previousTime, time)`. Invalid ticks/seek jumps add no sample and resync
  `previousTime` to the current time. Ticks while paused add no sample.
- `!playing && !ended` -> `paused`; returns to `singing` when playing resumes.
- `progress.sung` counts closed windows that currently meet the 35% threshold; `total` is fixed at
  start. It never decreases on seek-back and is set to the final result counts when finished.
- End: `finish()`, `ended`, or a different `songId`. A single result, with the original song
  (`title = title || fileName`, `artist = artist || ''`). `finish()` only applies in `singing`/`paused`.
- `finish()` leaves playback as-is and restores `setAutoAdvance(true)`. `cancel()` discards without
  result, leaves music paused when the session had paused/resumed it (pauses it if currently playing),
  and does not touch playback before the microphone is granted.
- Every exit (`finished`, `cancel`, error, destroy): `mic.stop()`, clear the interval, `setAutoAdvance(true)`,
  level 0 and voice false. Permission failure keeps state `idle`, sets `error`, and does not touch the player.
- `cancel` during a pending permission: start nothing when permission arrives.
- `dismiss()` clears `result` and moves `finished` back to `idle`.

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

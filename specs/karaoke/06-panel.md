# 06. Karaoke panel

## Files
`components/karaoke-panel/`, `app.component.{ts,html,scss,spec.ts}`, `i18n/dictionaries.ts`.

## Location
Inside `section.panel-viz`: Visualizer / Karaoke switch (`rightPanel` signal, default `viz`).
`<app-spectrogram>` is hidden with `[hidden]`, **not** with `@if` (do not recreate the worker or canvas).
No third tab in `view-switch`. On mobile `panel-viz` lives inside the Visualizer sub-tab of the Player; the
right-panel switch is disabled on phones (<768 px) where only the cover is shown, and stays enabled on
tablets and desktop.

## Rules
- The panel injects only `KARAOKE_SESSION`, `AUDIO_PLAYER`, `UI_I18N`. No scoring logic.
- The `KARAOKE_SESSION` stub is added to `app.component.spec.ts`.
- Switching panels or views does not call `cancel()`.

| State | Visible | Button |
|---|---|---|
| no song | `karaoke.noSong` | none |
| `!canStart()` | `karaoke.noSyncedLyrics` | none |
| `idle` | `karaoke.headphones` | `karaoke.start` |
| `calibrating` | `karaoke.calibrating` | `karaoke.cancel` |
| `singing` / `paused` | `karaoke.singing` / `karaoke.paused` | `karaoke.finish` |
| error | `karaoke.error.<MicError>` | `karaoke.retry` |

## i18n
Add each key to `I18N_KEYS` **and** to `en, es, pt, fr, ja, ko` (TypeScript fails if one is missing).
Also `karaoke.tab` and `karaoke.tabViz`. The default language is `en`.

| Key | es | en |
|---|---|---|
| karaoke.noSong | Elige una canción | Pick a song |
| karaoke.noSyncedLyrics | Esta canción no tiene letra sincronizada | This song has no synced lyrics |
| karaoke.headphones | Usa audífonos para un puntaje justo | Use headphones for a fair score |
| karaoke.calibrating | Guarda silencio un momento | Stay quiet for a moment |
| karaoke.start | Empezar a cantar | Start singing |
| karaoke.finish | Finalizar | Finish |

## Required tests (DOM + click)
One test per row; **Finish visible and functional in `singing`**; the switch does not destroy
`app-spectrogram` or call `cancel`; returning to the visualizer redraws the cover (if it fails, fix it in
`spectrogram.component.ts` with its test). Colors only from tokens; component style < 12 kB.

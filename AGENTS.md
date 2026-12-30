# AGENTS.md

Angular 19 standalone karaoke PWA. No NgModules. TypeScript strict. UI strings go through i18n in 6 languages (en default, es, pt, fr, ja, ko); add keys to `I18N_KEYS` and every dictionary.

## Commands
- `npm start` / `ng serve` — dev server at `localhost:4200`
- `npm run build` — prod build → `dist/karaoke/browser`; typechecks, builds the ngsw service worker, and **enforces budgets** (initial 600kB warn / 1MB error). Adding deps, or letting `music-metadata-browser` get statically bundled, will fail the build.
- `npm test` — `ng test` (Jasmine + Karma), specs co-located as `*.spec.ts`. Requires Chrome (`CHROME_BIN`). As root in a container, point `CHROME_BIN` to a wrapper that adds `--no-sandbox`.
- No lint script exists. `ng build` is the typecheck gate.

## Architecture essentials
- All DI runs through interfaces in `src/app/interfaces/` + `InjectionToken`s in `interfaces/tokens.ts`, bound in `app.config.ts`. Extractor/provider chains are `multi: true` (METADATA_EXTRACTOR, LYRICS_PROVIDER, TRANSLATION_PROVIDER). Components inject tokens, never concrete services.
- Current data flow: folder import via `showDirectoryPicker` (File System Access API; falls back to `<input webkitdirectory>` / drag-drop) → `services/catalog.service.ts` walks the `FileSystemDirectoryHandle` and builds `Song` objects holding `file`/`fileHandle` → `services/persistence.service.ts` stores a single `SavedFolder` (IDB `folder` store, key `'default'`) + per-song metadata (`song-meta` store) → `services/metadata-cache.service.ts` hydrates from that metadata and processes remaining songs lazily (debounced on `songs$`, idle-yielded, best-effort).
- **Audio bytes are never persisted.** `audio.service.ts` re-resolves the `File` from `song.file`/`song.fileHandle` and creates a `blob:` URL on demand. IDB version is v2, which deletes the legacy `songs` store. Don't reintroduce the old "cache the audio" model.
- Lyrics are not paired from local files at load: they come from online providers (LRCLIB → lyrics.ovh), embedded tags, or the batch lyrics flow; stored on the `Song` (`lyricsRaw`/`lrcTimings`) and persisted via `PersistenceService.updateSongMeta`.

## Working rules
- Read the code before asserting how it works. When docs and code conflict, the code wins: fix the doc in the same PR.
- Feature specs live under `specs/<feature>/`.
- Don't expand scope. If a spec is ambiguous or wrong, ask and update the spec first.
- Test user-visible behavior, including the negative case (silence scores 0), not only that a method was called.
- Never report a gate as passed unless you ran it.
- Logic goes in pure functions (`utils/`) or services; components render state and forward events.
- Ask for browser permissions only after a user action; every exit path releases the resource.

## Pitfalls
- `currentTime$` updates only on `timeupdate`; `currentSong$` re-emits the same song after metadata enrichment.
- Lyrics arrive by mutating `song.lrcTimings`; no stream announces it. `parseLRC` drops empty lines.
- `panel-layout.util.ts` and `cover-layout.util.ts` exist both in `src/app/` and `src/app/utils/`; the app imports the `src/app/` ones. Don't edit the copy by mistake.

## Web Workers (esbuild emits per-worker chunks)
- `services/metadata/metadata.worker.ts` — parses `music-metadata-browser` off-thread (5MB slice → full file → 15s timeout → main-thread extractor chain). Keep `music-metadata-browser` a dynamic import (`metadata-import.ts`); that's what keeps the initial bundle under budget.
- `services/spectrogram/spectrogram.worker.ts` — draws the FFT on a transferred `OffscreenCanvas`; falls back to main-thread `VizRenderer` when `transferControlToOffscreen` is unavailable (Safari < 16.4). The component gates the analyser's 60fps rAF loop with an `IntersectionObserver` (`AudioService.setAnalyzerActive`) and honours `prefers-reduced-motion`; keep that gate when touching the viz loop.
- The `buffer` polyfill is needed wherever `music-metadata-browser` runs: lazily inside `metadata-import.ts` (dynamic `import('buffer')` sets `globalThis.Buffer` just-in-time, keeping it out of the initial bundle) and in `metadata.worker.ts`. `src/polyfills.ts` no longer exists.

## Conventions
- All code, comments, documentation, specs, and commit messages are written in English. Localized UI strings in `src/app/i18n/dictionaries.ts` are the only exception.
- Commits use `verb: action` and are atomic: one per feature or cohesive set of related functionality.
- All colors come from CSS custom properties in `src/theme/_tokens.scss`. Themes apply via `data-theme` on `<html>`: `dark` (default), `light`, `dynamic` (cover-derived palette). No color literals outside the tokens file. The spectrogram canvas reads `--rgb-*` via `getComputedStyle`, but cached and refreshed with a `MutationObserver` — never per-frame.
- TypeScript is strict and uses `noPropertyAccessFromIndexSignature` + `isolatedModules`. `.editorconfig`: 2-space indent, single quotes for TS.

## Tests
- Specs follow Jasmine + Karma with `TestBed` (real template + DOM interaction). Services/components inject tokens, so specs stub the exact `InjectionToken`s (see `song.service.spec.ts`, `components/song-list/song-list.component.spec.ts`).
- Any UI/component/directive change or new feature must add or update the corresponding `*.spec.ts` (integration-style TestBed + DOM interaction) covering happy path, failure/edge cases, and the affected user flow.
- Minimum coverage gate: **80%** (statements/branches/functions/lines), enforced by `karma.conf.js` when `COVERAGE_CHECK=true` (`test:ci`). Branches were at 80.04% on 2026-12-29: cover new code with >= 90% branches. Do not merge changes that drop below the threshold.
- Default: mock only at the injected service/token boundary. For flows that depend on browser APIs (File System Access, Audio/Canvas/MediaSession, matchMedia, observers, clipboard, URL/Image/FileReader, etc.), use isolated browser-API-simulated specs (`*.browser-api.spec.ts` or explicit `browser-api` describe) with full global cleanup; never use E2E.
- Commands: `npm run test:unit` (services/utils/base specs), `npm run test:ui` (component/directive specs), `npm run test:ci` (full suite + coverage gate, headless), `npm test` (interactive), `npm run build`.
- CI runs on PR/push to `main` (`.github/workflows/ci.yml`): `npm ci` → `npm run build` → `npm run test:ci`. Deploy stays on Vercel (merge to `main`).
- After a feature/fix lands on `main` and Vercel deploys it, smoke-test it at https://apollo-s-jukebox.vercel.app/
# AGENTS.md

Angular 19 standalone karaoke PWA. No NgModules. TypeScript strict. UI copy is Spanish.

## Commands
- `npm start` / `ng serve` — dev server at `localhost:4200`
- `npm run build` — prod build → `dist/karaoke/browser`; typechecks, builds the ngsw service worker, and **enforces budgets** (initial 600kB warn / 1MB error). Adding deps, or letting `music-metadata-browser` get statically bundled, will fail the build.
- `npm test` — `ng test` (Jasmine + Karma), specs co-located as `*.spec.ts`. Requires Chrome; use `--browsers=ChromeHeadless` headlessly. No karma.conf is committed.
- No lint script exists. `ng build` is the typecheck gate.

## Architecture essentials
- All DI runs through interfaces in `src/app/interfaces/` + `InjectionToken`s in `interfaces/tokens.ts`, bound in `app.config.ts`. Extractor/provider chains are `multi: true` (METADATA_EXTRACTOR, LYRICS_PROVIDER, TRANSLATION_PROVIDER). Components inject tokens, never concrete services.
- Current data flow: folder import via `showDirectoryPicker` (File System Access API; falls back to `<input webkitdirectory>` / drag-drop) → `services/catalog.service.ts` walks the `FileSystemDirectoryHandle` and builds `Song` objects holding `file`/`fileHandle` → `services/persistence.service.ts` stores a single `SavedFolder` (IDB `folder` store, key `'default'`) + per-song metadata (`song-meta` store) → `services/metadata-cache.service.ts` hydrates from that metadata and processes remaining songs lazily (debounced on `songs$`, idle-yielded, best-effort).
- **Audio bytes are never persisted.** `audio.service.ts` re-resolves the `File` from `song.file`/`song.fileHandle` and creates a `blob:` URL on demand. IDB version is v2, which deletes the legacy `songs` store. Don't reintroduce the old "cache the audio" model.
- Lyrics are not paired from local files at load: they come from online providers (LRCLIB → lyrics.ovh), a manual `.lrc` upload, or the LRC matching flow; stored on the `Song` (`lyricsRaw`/`lrcTimings`) and persisted via `PersistenceService.updateSongMeta`.

## ⚠ CONTEXT.md is stale — trust the code
`CONTEXT.md` (also loaded as agent instructions) documents the pre-`change-the-data-loader` architecture: `cache-db.ts` / `cache.service.ts` / `cache.worker.ts` storing full audio in IDB, FileLoader generating object URLs, `.lrc` pairing at load. Those files no longer exist. Replacements: `services/catalog.service.ts`, `services/persistence-db.ts`, `services/persistence.service.ts`, `services/metadata-cache.service.ts`. When the doc and the code conflict, the code wins.

## Web Workers (esbuild emits per-worker chunks)
- `services/metadata/metadata.worker.ts` — parses `music-metadata-browser` off-thread (5MB slice → full file → 15s timeout → main-thread extractor chain). Keep `music-metadata-browser` a dynamic import (`metadata-import.ts`); that's what keeps the initial bundle under budget.
- `services/spectrogram/spectrogram.worker.ts` — draws the FFT on a transferred `OffscreenCanvas`; falls back to main-thread `VizRenderer` when `transferControlToOffscreen` is unavailable (Safari < 16.4). The component gates the analyser's 60fps rAF loop with an `IntersectionObserver` (`AudioService.setAnalyzerActive`) and honours `prefers-reduced-motion`; keep that gate when touching the viz loop.
- The `buffer` polyfill is needed wherever `music-metadata-browser` runs: lazily inside `metadata-import.ts` (dynamic `import('buffer')` sets `globalThis.Buffer` just-in-time, keeping it out of the initial bundle) and in `metadata.worker.ts`. `src/polyfills.ts` no longer exists.

## Conventions
- All colors come from CSS custom properties in `src/theme/_tokens.scss`. Themes apply via `data-theme` on `<html>`: `dark` (default), `light`, `dynamic` (cover-derived palette). No color literals outside the tokens file. The spectrogram canvas reads `--rgb-*` via `getComputedStyle`, but cached and refreshed with a `MutationObserver` — never per-frame.
- TypeScript is strict and uses `noPropertyAccessFromIndexSignature` + `isolatedModules`. `.editorconfig`: 2-space indent, single quotes for TS.

## Tests
- Specs follow Jasmine + Karma with `TestBed` (real template + DOM interaction). Services/components inject tokens, so specs stub the exact `InjectionToken`s (see `song.service.spec.ts`, `components/song-list/song-list.component.spec.ts`).
- Any UI/component/directive change or new feature must add or update the corresponding `*.spec.ts` (integration-style TestBed + DOM interaction) covering happy path, failure/edge cases, and the affected user flow.
- Minimum coverage gate: **80%** (statements/branches/functions/lines). Do not merge changes that drop below the threshold.
- Default: mock only at the injected service/token boundary. For flows that depend on browser APIs (File System Access, Audio/Canvas/MediaSession, matchMedia, observers, clipboard, URL/Image/FileReader, etc.), use isolated browser-API-simulated specs (`*.browser-api.spec.ts` or explicit `browser-api` describe) with full global cleanup; never use E2E.
- Commands: `npm run test:unit` (services/utils/base specs), `npm run test:ui` (component/directive specs), `npm run test:ci` (full suite + coverage gate, headless), `npm test` (interactive), `npm run build`.
- CI runs on PR/push to `main` (`.github/workflows/ci.yml`): `npm ci` → `npm run build` → `npm run test:ci`. Deploy stays on Vercel (merge to `main`).
- After a feature/fix lands on `main` and Vercel deploys it, smoke-test it at https://apollo-s-jukebox.vercel.app/
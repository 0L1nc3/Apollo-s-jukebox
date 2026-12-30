# U03. Controls within thumb reach

## Rules
- Mobile: playback bar **at the bottom**: progress, title and artist on one line, previous / play / next and modes. Height <= 120 px plus `env(safe-area-inset-bottom)`.
- Add `viewport-fit=cover` to `index.html` (without it safe areas are 0).
- Landscape (`max-height: 500px`): a single row; compact header and tabs. Total <= 30% of the height.
- Volume on mobile: inside "More". If the browser does not allow setting it (iOS), hide it instead of showing a control that does nothing.
- The update banner must not cover the bar.

## Tests
Order and presence by size (matchMedia stub), actions unchanged, volume hidden if not adjustable.

## Acceptance
`audit.mjs U01 U03` passes. Manual: iPhone installed as PWA, nothing under the home indicator.

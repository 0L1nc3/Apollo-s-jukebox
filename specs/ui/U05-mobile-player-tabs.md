# U05. Lyrics first on mobile

## Rules
- In the mobile Player, sub-tabs **Lyrics / Visualizer / Queue**, with lyrics active by default. Reuse
  `mobilePanel`, `setMobilePanel`, and the existing `tabs.lyrics` and `tabs.viz` keys (they exist and are
  unused).
- The active panel fills the remaining height; no nested page scroll.
- Hide panels with CSS, not `@if` (do not recreate the spectrogram or lose the lyrics scroll position).
- Returning to "Lyrics" centers the active line. Returning to "Visualizer" redraws the cover.
- On phones (<768 px), the Visualizer tab shows only the cover and the spectrogram/karaoke switch is
  disabled. On tablets (768-1023 px), both spectrogram and karaoke remain enabled.

## Tests
Default tab, switching, `aria-selected`, components not recreated, desktop shows the three panels,
phone/tablet switch state.

## Acceptance
`audit.mjs U05` passes.

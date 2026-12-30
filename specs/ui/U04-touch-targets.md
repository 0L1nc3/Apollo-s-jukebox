# U04. Touch targets and accessible names

## Rules
- With `@media (pointer: coarse)`: touch area >= 44x44 px on every visible control (it may be enlarged with
  padding or a pseudo-element without growing the icon; the audit measures the control box).
- On touch, **a single tap on the row plays** (today only double click or a 17x17 px button). Adding to the
  queue keeps its button and does not trigger playback. On desktop double click remains.
- Translated `aria-label` on volume, search and the progress bar.
- Panel separators: hidden on touch; on desktop, `tabindex` and arrow keys to resize.

## Tests
Touch vs double click according to `matchMedia`, isolated queue button, labels, keyboard resizing.

## Acceptance
`audit.mjs U04` passes.

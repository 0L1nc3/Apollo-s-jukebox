# U01. Usable progress bar

## Files
New `components/seek-bar/` (uses `AUDIO_PLAYER`); `app.component.*` uses it instead of `.seekbar`.

## Rules
- `role="slider"`, `tabindex="0"`, `aria-label`, `aria-valuemin/max/now`, `aria-valuetext` with `formatTime`.
- Drag with pointer events; while dragging show the target time and `seek` on release.
- `pointercancel` discards the drag.
- Keyboard: arrows ±5 s, Home, End. The global shortcut must not duplicate the jump (`stopPropagation`).
- 44 px tall touch area even if the visible line is thin; thumb always visible on touch.
- On mobile it takes its own row. With duration 0, `aria-disabled` and no `seek`.

## Tests
Click, drag, cancel, each key, limits 0 and duration, duration 0, ARIA attributes.

## Acceptance
`audit.mjs U01` passes.

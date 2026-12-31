# UI/UX improvements

## Objective
Make the app usable with a thumb on mobile, make good use of tablet and desktop, and preserve its identity
(same themes and tokens). It is not a visual redesign.

## Baseline (main build, Chromium, 2026-12-29)
| Size | Measured problem |
|---|---|
| 360x740 | Progress bar is **6 px**: it cannot be scrubbed. Header 143 px; bars 290 px (39%). Lyrics start at y=697. |
| 740x360 | Bars take 176 px (49%). |
| 820x1180 | One theme button is off-screen; lyrics are 328 px tall. |
| Touch | Row buttons are 17x17 px; volume is 6 px tall. |
| All | The progress bar is a `div` with no role or keyboard support. |

## Common rules
- One spec per commit, with the `implementar-spec` skill. Colors only from tokens. No runtime dependencies.
- New strings in `I18N_KEYS` and in all 6 languages. Branch coverage of new code >= 90%.
- Before and after: screenshot at the sizes the spec touches.
- Breakpoints: mobile `<768`, tablet `768-1023`, desktop `>=1024`; landscape under `max-height: 500px`.

## Verification
1. Karma tests for the spec and `bash .claude/skills/implementar-spec/scripts/verify.sh`.
2. Layout (only specs with an audit rule):
   ```bash
   npm i --no-save playwright-core
   npm run build && CHROME_BIN=/path/to/chrome node specs/ui/audit/audit.mjs U01
   ```
`AGENTS.md` forbids E2E. The audit is **optional**: it is not part of `npm test`, CI or `package.json`.
If you do not want it, delete `audit/` and check the sizes by hand.

The audit measures the Player view with test songs; it does not cover the List, dialogs or themes.

## Order (by impact)
| Spec | Improvement | Depends on | Audit | Status |
|---|---|---|---|---|
| U01 | Usable progress bar | - | U01 | [x] |
| U02 | Compact header | - | U02 | [x] |
| U03 | Controls within thumb reach | U01, U02 | U03 | [x] |
| U04 | Touch targets and accessible names | U02, U03 | U04 | [x] |
| U05 | Lyrics first on mobile | U03 | U05 | [x] |
| U06 | Tablet layout | U02 | U06 | [x] |
| U07 | Mobile song list | U04 | - | [x] |
| U08 | Empty and error states | - | - | [x] |
| U09 | Accessibility and readability | - | - | [x] |
| U10 | Shortcuts and mute | U01 | - | [x] |
| U11 | Resume where you left off | - | - | [x] |
| U12 | Keep the screen on with lyrics | - | - | [x] |

## Karaoke crossover
`specs/karaoke/06-panel.md` puts the switch in `panel-viz`. Do U05 first: on mobile karaoke will live inside the
"Now Playing" tab and lyrics must stay visible above or below it; adjust that spec when implementing it.

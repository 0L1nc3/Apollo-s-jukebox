# U02. Compact header

## Rules
- Below 1024 px: a single row of <= 64 px with the logo, folder and a "More" button.
- "More" opens a sheet with language, theme, background, process lyrics and install. Escape, clicking outside and focus return.
- The song counter appears only once (today it is repeated in the header and in `file-loader`).
- "Refresh folder" moves into the sheet on mobile.
- Replace the hard-coded `aria-label="Tema"` with an i18n key.
- The theme and batch lyrics dialogs must still open from the sheet.

## Tests
Open and close (3 ways), each option calls the same thing as today, desktop unchanged, translated label.

## Acceptance
`audit.mjs U02` passes.

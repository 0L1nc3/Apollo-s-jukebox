# U09. Readability and accessibility

## Rules
- `document.documentElement.lang` follows the selected language.
- On touch devices, base text is at least 15 px (`--font-root` would otherwise drop to 13 px on small screens).
- Inactive modes and dimmed text meet at least 3:1 for icons and 4.5:1 for text in the dark, light and
  dynamic themes, using the helpers in `utils/contrast.util.ts`.
- The custom theme is no longer offered in the UI: a saved `custom` preference falls back to `dark`, and the
  customizer only opens the background panel. The internal custom-theme service code is kept.
- The active mode is distinguished by more than color; modes and themes expose `aria-pressed`.
- Every control has a visible focus indicator.

## Tests
`lang` updates when the language changes; `aria-pressed` on modes and themes; computed token contrast for each
fixed theme; dynamic palette contrast; saved `custom` theme fallback; custom theme absent from the theme picker.

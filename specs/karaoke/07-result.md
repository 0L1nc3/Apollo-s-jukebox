# 07. Result

## Files
`components/karaoke-score-popup/`, mounted in `app.component.html`.

## Rules
- Appears when `result` is not null, on any tab.
- Shows title, artist (if present), score, sung lines / total, and a phrase clarifying it does not measure pitch.
- Message per range (>=90, >=75, >=60, >=40, rest) with i18n keys; no hardcoded text in the code.
- `role="dialog"`, `aria-modal`, focus on the Close button when opening; closes with the button, Escape, or clicking the backdrop.
- `AppComponent.handleKeyboard` does nothing when the result dialog is open.
- Closing calls `dismiss()`.

## Required tests
No DOM without a result; 90/75/60/40 boundaries; no artist; three ways to close; clicking inside does not close;
shortcuts blocked; language changes.

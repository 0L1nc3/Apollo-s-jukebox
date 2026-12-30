# U06. Tablet layout (768-1023 px)

## Rules
- Two columns: lyrics (>= 420 px) and cover/visualizer. The queue opens as a lateral drawer from a "Queue" button.
- Do not overwrite the saved desktop panel widths.
- In narrow portrait, stack the cover above the lyrics when two columns do not fit.

## Tests
Columns by size (`matchMedia` stub), opening and closing the queue, desktop width preferences untouched,
hot media-query changes.

## Acceptance
`audit.mjs U06 U02` passes.

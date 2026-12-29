# 08. Live feedback and real test

## Rules
- Voice meter bound to `level`, with a visual "I hear you" indicator when it exceeds the threshold.
- Counter from `progress()`, which advances as each line closes (extend 05 if needed).
- Use CSS (no canvas). Respect `prefers-reduced-motion`.
- Usable at 360 px width.

## Tests
Level 0 and 1 reflected in the DOM (clamped to 0..1); counter updated; reduced motion with no animation.

## Manual test on the deploy (done by a person)
- [ ] Android Chrome, with headphones: singing raises it; silent is near 0.
- [ ] Desktop with speakers: note the score in silence. If it exceeds 10, review D7 and the threshold in 02.
- [ ] iOS Safari: permission, music keeps playing when enabling the microphone.
- [ ] Mobile: after calibrating, music starts on its own from 0.
- [ ] Test 3 songs singing well and note the score; if low due to LRC offset, review D2.
- [ ] Denying permission shows the message and the app stays usable.
- [ ] The browser microphone indicator turns off when finished.

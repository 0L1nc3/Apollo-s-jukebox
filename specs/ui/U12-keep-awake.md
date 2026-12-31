# U12. Keep the screen on with lyrics

## Rules
- Request Screen Wake Lock while: playing, synced lyrics are present, and the Player is visible.
- Release it on pause, leaving, or destroy; request it again when returning to the tab.
- Unsupported or rejected request: do nothing and show no error.
- Own service with token; switch in "More".

## Tests
Each condition, reacquisition, unsupported, rejection, no duplicate locks.

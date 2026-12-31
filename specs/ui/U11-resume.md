# U11. Resume where you left off

## Rules
- Save in preferences: song id, second, and view. At most every 5 s and when the tab is hidden.
- On open, offer "Continue with <title> at m:ss". **No autoplay.**
- If the song or file is no longer available, offer nothing.
- Corrupt data is ignored.

## Before implementing
Verify that the id is preserved after restoring the folder, both with the folder picker and with the fallback input
(this one does not save the files).

## Tests
Throttled saving, restoring, missing song, corrupt data, dismiss.

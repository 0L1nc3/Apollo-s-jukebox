# Apollo's Jukebox: Product Context

A PWA for playing local music with synchronized lyrics. Deploy: https://apollo-s-jukebox.vercel.app/
Architecture and technical guidelines: `AGENTS.md` (not repeated here to prevent them from becoming outdated).

## Screens
Two views: **List** and **Player**. The player has three panels: queue, lyrics, and cover art/visualizer.

## Main Flow
Choose folder -> list -> play -> lyrics (embedded tags or online search).

## Glossary
- **Synchronized lyrics**: `lrcTimings`, lines with timing and text, without melody.
- **Line window**: the interval during which a line is expected to be sung.
- **Session**: from “Start Singing” to the result.

## Priorities
1. Do not interrupt the current playback.
2. Nothing from the microphone is saved or sent.
3. Mobile and desktop.
4. No new dependencies and within the bundle’s budget.

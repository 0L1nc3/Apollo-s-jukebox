# Apollo's Jukebox

A Progressive Web App (PWA) for local music playback and karaoke. It loads local audio folders, extracts metadata and cover art, and displays synchronized LRC lyrics.

- Live demo: https://apollo-s-jukebox.vercel.app/

---

## Features

- **Local folder loading** via folder picker and drag & drop (File System Access API / `webkitdirectory` where available)
- **Multi-format audio support**: MP3, FLAC, AAC/M4A, OGG, WAV (browser-dependent playback support)
- **Automatic metadata extraction**: title, artist, album, year, genre, duration, and embedded cover art
- **Synchronized LRC lyrics** with active-line highlighting, auto-scroll, and smooth transitions
- **Online lyrics search** with provider fallback (LRCLIB → lyrics.ovh) and manual `.lrc` file loading
- **Lyrics and cover embedding** into audio files using TagLib WASM (including batch lyrics embedding)
- **Real-time spectrogram** (FFT) with 4 visualization modes: bars, line, radial, and blocks
- **Playback controls**: play/pause, previous/next, seek, volume, and play modes (sequential, random, loop list, loop one)
- **Keyboard shortcuts**: Space (play/pause), ←/→ (seek ±5s), ↑/↓ (volume)
- **Media Session API support** for system media keys and lockscreen controls
- **Themes and customization**: dark, light, dynamic (palette generated from cover art), and custom theme/background settings
- **Multi-language UI**: English, Spanish, Portuguese, French, Japanese, and Korean
- **Offline-ready PWA**: service worker caching and IndexedDB persistence for songs and metadata

---

## Performance

Heavy work is offloaded to Web Workers to keep the main thread responsive:

| Worker | Responsibility | Fallback |
|---|---|---|
| `metadata-worker` | Parses audio metadata and cover art with `music-metadata-browser` | Main-thread extractor chain |
| `spectrogram-worker` | Renders FFT visualization on an `OffscreenCanvas` | Main-thread renderer when `OffscreenCanvas` transfer is unavailable |
| `cache-worker` | Reads file buffers and writes IndexedDB cache in batches | Main-thread IndexedDB writes |

Additional optimizations include cached spectrogram palette refresh via `MutationObserver` (no per-frame computed-style reads), paused animation when hidden or not playing, and a smaller initial bundle by lazy-loading metadata parsing.

---

## External APIs (Lyrics)

| Provider | Endpoint | Notes | Priority |
|---|---|---|---|
| **LRCLIB** | `https://lrclib.net/api/get` (and search endpoints) | Synced and plain lyrics | 1st |
| **lyrics.ovh** | `https://api.lyrics.ovh/v1/{artist}/{title}` | Plain lyrics fallback | 2nd |

Flow: when a song has no local lyrics, the app tries LRCLIB first, then lyrics.ovh. If no result is found, the UI shows a "lyrics not found" state.

---

## Requirements

- **Node.js** >= 18
- **npm** >= 9
- A modern browser with support for:
  - Web Audio API (`AudioContext`, `AnalyserNode`)
  - IndexedDB
  - ES2022
  - Drag & Drop / File APIs (File System Access API improves folder handling)

---

## Getting Started

```bash
# Clone the repository
git clone https://github.com/0L1nc3/Apollo-s-jukebox.git
cd Apollo-s-jukebox

# Install dependencies
npm install

# Start the development server
npm start
# or: ng serve

# Open
# http://localhost:4200/
```

> Note: `prebuild`, `prestart`, and `prewatch` automatically copy `taglib-web.wasm` into `public/` (`scripts/copy-taglib-wasm.mjs`).

---

## Scripts

| Command | Description |
|---|---|
| `npm start` | Start the Angular development server |
| `npm run build` | Create a production build in `dist/` |
| `npm run watch` | Build in watch mode (development) |
| `npm test` | Run unit tests (Karma + Jasmine) |
| `npm run icons` | Generate app icons |

---

## Docker

Run the production build with Docker/Nginx:

```bash
docker compose up --build
```

- App: http://localhost:935
- The container serves the production build using `Dockerfile` + `nginx.conf`

---

## Deployment

- **Vercel** is configured via `vercel.json` (`npm run build`, output: `dist/karaoke/browser`, SPA rewrite to `index.html`).
- Production deployment is handled through the repository's GitHub/Vercel integration on `main`.

---

## Project Notes

- Song metadata and cache are persisted in IndexedDB for faster reloads across sessions.
- The app is installable as a PWA (`ngsw-config.json` / Angular service worker).
- Lyrics API responses are cached by service worker data groups.

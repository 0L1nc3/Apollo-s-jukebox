# Apollo's jukebox — Proyecto

## Tech Stack
- **Framework**: Angular 19 standalone (sin NgModules)
- **UI**: HTML nativo + CSS3 (SCSS por componente). Sin librerías de UI para el layout: headers, tablas, controles, panels hechos a mano.
- **Iconos**: `material-icons` (fuente tipográfica), usados con `<span class="material-icons">` en todos los componentes y en el shell.
- **Lenguaje**: TypeScript 5.7 strict
- **Build**: Angular CLI 19 con esbuild
- **Estilos**: SCSS con **design tokens CSS custom properties** centralizados en `src/theme/_tokens.scss`. Soporte de **temas** con `data-theme` en `<html>` (por defecto oscuro, con tema claro predefinido; los temas personalizados se agregan definiendo `[data-theme="..."]` con overrides de los tokens). Ninguna literal de color fuera del archivo de tokens.
- **Persistencia**: IndexedDB via `idb` (esquema compartido entre main y worker en `cache-db.ts`)
- **Audio**: Web Audio API + AnalyserNode para FFT
- **Metadatos**: `music-metadata-browser` (FLAC/MP3/AAC/OGG/WAV/WMA), parseado en **Web Worker** (`metadata.worker.ts`) y cargado con import dinámico (fuera del bundle inicial)
- **Web Workers**: `new Worker(new URL(...), { type: 'module' })` → esbuild genera chunks por worker (`metadata-worker`, `spectrogram-worker`, `cache-worker`). Cada worker tiene fallback automático al hilo principal.
- **Visualización**: Canvas 2D renderizado en worker vía **OffscreenCanvas** (fallback main-thread si `transferControlToOffscreen` no está disponible, p.ej. Safari < 16.4)
- **Letras**: Parseo LRC custom + APIs externas (LRCLIB, lyrics.ovh)
- **Testing**: Jasmine + Karma
- **PWA**: Service worker (ngsw)

## Deploy / verificación
- Deploy en Vercel (`vercel.json`): build prod y sirve `dist/karaoke/browser` con rewrites SPA.
- CI (GitHub Actions, `.github/workflows/ci.yml`) corre en PR/push a `main`: `npm ci` → `npm run build` → `npm run test:ci` (coverage gate 80%).
- Cuando una implementación o feature se fusione en `main` y Vercel la despliegue, probarla en: https://apollo-s-jukebox.vercel.app/

## Testing
- Jasmine + Karma (`TestBed`, template real + interacción DOM). Specs co-locados `*.spec.ts`.
- Regla: cualquier cambio/feature en UI/componentes/directivas debe agregar o actualizar su `*.spec.ts` (happy path + fallo/borde + flujo de usuario afectado).
- Cobertura mínima obligatoria: **80%** (statements/branches/functions/lines). No bajar el umbral.
- Por defecto mockear solo en el límite de servicios/tokens inyectados. Para flujos que dependen de APIs del navegador (File System Access, Audio/Canvas/MediaSession, matchMedia, observers, clipboard, URL/Image/FileReader, etc.), usar specs aisladas de simulación de browser API (`*.browser-api.spec.ts` o `describe` explícito `browser-api`) con cleanup completo de globals; nunca E2E.
- Comandos: `npm run test:unit`, `npm run test:ui`, `npm run test:ci` (suite completa + gate), `npm test`, `npm run build`.

## Features principales
- Carga de carpetas `.kar/` con drag & drop o selector de archivos (`webkitdirectory`)
- Soporte multi-formato: FLAC, MP3, AAC, OGG, WAV
- Uso de metadatos: título, artista, álbum, año, género, duración
- Letras sincronizadas LRC con línea activa destacada y scroll automático
- Búsqueda online de letras vía LRCLIB y lyrics.ovh
- Carga manual de archivos .lrc
- Espectrograma en tiempo real (FFT) con barras simétricas + mirror + peak dots
- Portada extraída automáticamente (mostrada bajo el espectrograma)
- 4 modos de reproducción: sequential, random, loop, loop-one
- Seek, volumen, controles de transporte (prev/play-pause/next)
- Caché offline en IndexedDB
- Lista de canciones con búsqueda y ordenamiento por columnas
- Temas claro/oscuro con toggle y custom properties

## Arquitectura

### Layout general
```
.app-shell (flex column, height 100vh)
├─ header.header → brand (+material-icon) + <app-file-loader> + song-count + btn theme-toggle
├─ div.controls-bar → now-playing, transporte (botones + iconos),
│                     modo, seekbar (div .seekbar/.seek-fill/.seek-thumb),
│                     volumen (input[type=range])
└─ main.main (flex:1, overflow hidden, flex row)
    ├─ section.panel.panel-list (width 30%) → <app-song-list />
    ├─ section.panel.panel-lyrics (50%)     → <app-lyrics-display />
    └─ aside.panel.panel-viz (20%)          → <app-spectrogram />
```

### Theming (`src/theme/_tokens.scss`)
- Vocabulario de tokens semánticos centralizado (superficies `--bg-*`, texto `--text-*`, acento `--brand*`, bordes `--border-*`, scrollbar `--scroll-*`, gradientes `--gradient-*`, glows `--glow-*`, componentes del visualizador `--rgb-*`).
- Tema por defecto: `:root` = oscuro. `[data-theme='light']` = claro predefinido.
- Los temas se aplican con `data-theme` en `document.documentElement`; `AppComponent` expone `toggleTheme()`/`isDarkTheme()`.
- Temas personalizados: agregar un bloque `[data-theme="mi-tema"] { --brand: …; --bg-app: …; }` (cualquier override hereda el tema base oscuro).
- El espectrograma (canvas) lee los colores en tiempo de render mediante `getComputedStyle` sobre las variables `--rgb-*`, para que el visualizador siga la raíz. La paleta se cachea y se refresca vía `MutationObserver` sobre `data-theme`/`style`, evitando lecturas de estilo por frame.

### Modelos (`src/app/models/`)
- `song.model.ts` — interfaces `Song` y `LyricLine`. Tipos auxiliares: `SortField`, `SortDirection`, `PlayMode`, `ThemeName`, `VizMode`, `LanguageCode`, `LyricsMode`.
- `language.model.ts` — `LANGUAGES` (metadatos de los 6 idiomas), `DEFAULT_LANGUAGE` ('en'), guard `isLanguageCode()`.

### Interfaces (`src/app/interfaces/`)
- `audio-player.interface.ts` — `IAudioPlayer` (play, togglePlay, seek, setVolume, formatTime, observables currentSong$/isPlaying$/currentTime$/duration$/volume$)
- `playback-orchestrator.interface.ts` — `IPlaybackOrchestrator` (next, prev, setPlayMode, playMode$)
- `audio-analyzer.interface.ts` — `IAudioAnalyzer` (frequencyData$, frequencyDataValue, isPlayingValue)
- `song-repository.interface.ts` — `ISongRepository` (songs$, setSongs, addSongs, toggleSort)
- `cache-store.interface.ts` — `ICacheStore` (saveSongs, loadSongs, hasPatchSongs, clearCache, getCachedCount)
- `metadata-service.interface.ts` — `IMetadataService` (extractMetadata)
- `metadata-extractor.interface.ts` — `IMetadataExtractor` (canHandle, extract) + `MetadataResult`
- `lyrics-service.interface.ts` — `ILyricsService` (parseLRC, searchLyricsOnline)
- `lyrics-provider.interface.ts` — `ILyricsProvider` (fetchLyrics) + `LyricsResult` + `LyricsQuery` (artist, title, album?, lang?, duration?, mode)
- `translation-provider.interface.ts` — `ITranslationProvider` (translate)
- `translation-service.interface.ts` — `ITranslationService` (translate, translateLines)
- `color-palette.interface.ts` — `ColorPalette` (paleta del visualizador derivada de la portada) + `IColorPaletteService` (extractPalette)
- `preferences.interface.ts` — `IPreferencesService` (persistencia de preferencias: idioma, tema, volumen, modo de reproducción, orden/sort, buscador, modo de visualización)
- `pwa.interface.ts` — `IPwaService` (registro/estado del service worker, PWA)
- `tokens.ts` — `InjectionToken` para cada interfaz (AUDIO_PLAYER, PLAYBACK_ORCHESTRATOR, AUDIO_ANALYZER, SONG_REPOSITORY, CACHE_STORE, METADATA_SERVICE, METADATA_EXTRACTOR, LYRICS_SERVICE, LYRICS_PROVIDER, COLOR_PALETTE_SERVICE, PREFERENCES_SERVICE, PWA_SERVICE, TRANSLATION_SERVICE, TRANSLATION_PROVIDER)

### Servicios (`src/app/services/`)
- `audio.service.ts` — implementa `IAudioPlayer` + `IPlaybackOrchestrator` + `IAudioAnalyzer`. Usa `HTMLAudioElement` + `AudioContext` + `AnalyserNode`. Manejo async de `AudioContext.resume()`, error handling, Media Session API. Expone observables por cada interfaz.
- `song.service.ts` — implementa `ISaveSongRepository`. Estado de la lista de canciones via `BehaviorSubject<Song[]>` con sort interno.
- `cache.service.ts` — implementa `ICacheStore`. Persistencia en IndexedDB vía `idb`. `saveSongs` delega el parseo/escritura a un **cache worker** (portadas leídas en main, `File`s clonados por estructura), con fallback al hilo principal ante cualquier error/timeout. `loadSongs` progresivo con cursor.
- `cache-db.ts` — esquema IndexedDB compartido main/worker (`StoredSong`, `SaveEntry`, `openCacheDB()`). Base "karaoke-cache", store "songs".
- `cache.worker.ts` — worker de caché: lee `File.arrayBuffer()` y escribe en lotes con progreso (`{type, done, total}`).
- `lyrics/`:
  - `lyrics.service.ts` — implementa `ILyricsService`. Orquesta múltiples `ILyricsProvider` para búsqueda online. Resuelve `lang` desde las preferencias y pasa `LyricsQuery` a cada provider.
  - `providers/lrclib-provider.ts` — `LRCLIBProvider` (implementa `ILyricsProvider`). Consulta LRCLIB API: `/api/get` exacto + `/api/search` con scoring (`scoreRecord`: título/artista/álbum, duración ±2s, bonus sincronizada, penalización ` - Single`/` - EP`). Rechaza resultados romanized (`\(romantiz[ea]d\)`)/instrumentales y, si nada matchea, reintenta con `artist - title` derivado del nombre de archivo (`filename-parse.ts`). Sin filtrado por idioma preferido (una canción JAP devuelve letra JAP).
  - `providers/lyrics-ovh-provider.ts` — `LyricsOvhProvider` (implementa `ILyricsProvider`). Consulta lyrics.ovh API.
- `translation/`:
  - `translation.service.ts` — implementa `ITranslationService`. Orquesta `ITranslationProvider`, cachea en memoria y traduce líneas en lote (batching) con fallback por línea.
  - `google-gtx-provider.ts` — `GoogleGtxProvider` (traducción gratis sin clave vía endpoint GTX de Google).
  - `edge-translate-provider.ts` — `EdgeTranslateProvider` (fallback gratis de Microsoft Edge).
- `metadata/`:
  - `metadata.service.ts` — implementa `IMetadataService`. Enruta archivos de audio a un **metadata worker** (slice de 5MB transferible con timeout 15s, fallback a archivo completo y a la cadena de extractores). `music-metadata-browser` se carga con `import()` dinámico (solo en el chunk del worker).
  - `metadata.worker.ts` — worker que parsea `music-metadata-browser` y devuelve metadatos + portada en un solo parse.
  - `music-metadata-browser-extractor.ts` — `MusicMetadataBrowserExtractor` (FLAC/MP3/AAC/OGG/WAV/WMA via `music-metadata-browser`).
  - `cover-art-extractor.ts` — `CoverArtExtractor` (portada desde `music-metadata-browser`).
- `spectrogram/`:
  - `viz-renderer.ts` — `VizRenderer`: lógica de dibujo compartida (bars/line/radial/blocks, mirror, peak dots, glow) usada por el worker y por el fallback main-thread. Re-exporta `VizMode`.
  - `spectrogram.worker.ts` — worker de render: recibe el `OffscreenCanvas` (transferido) y dibuja el FFT vía `requestAnimationFrame`; mensajes `init/resize/mode/palette/data`.

### Utilidades (`src/app/utils/`)
- `lrc-utils.ts` — `parseLRC()` y `formatTime()` como funciones puras.
- `filename-parse.ts` — `extractFromFileName()`: deriva `{artist, title}` del nombre de archivo cortando por el primer `-` (fallback cuando la metadata no arroja resultados).

### Componentes (`src/app/components/`)
- `file-loader/` — selector drag-drop con `.drop-zone`, `.cache-info`, `.spinner`, botones `.change-btn`. Inyecta `ISongRepository` + `IMetadataService`. Procesa audio, empareja .lrc, extrae metadatos, cachea en IndexedDB.
- `song-list/` — lista con búsqueda (`<input>` + `.search-box`) y `<table>` con `th`/`td`. Inyecta `ISongRepository` + `IAudioPlayer`. Fila activa destacada con tokens de acento. Ordenamiento por título con flechas.
- `lyrics-display/` — panel de letras. Inyecta `IAudioPlayer` + `ILyricsService` + `ITranslationService` + `IPreferencesService`. Toggle de modos Original/Traducido, scroll y línea activa destacada, estados searching/error/sin letra, traducción línea a línea con caché, botones de acciones `.action-btn`.
- `spectrogram/` — Canvas con animación FFT vía `requestAnimationFrame`. Inyecta `IAudioAnalyzer` + `IAudioPlayer` + `IPreferencesService`. Render en **worker** con `OffscreenCanvas` transferido (`transferControlToOffscreen`), con **fallback main-thread** (`VizRenderer`) si el navegador no lo soporta. Detección `hasWorkerSupport()`. Paleta cacheada con `MutationObserver`, portada abajo, 4 modos de visualización persistidos (bars/line/radial/blocks).

### Entry
- `main.ts` — `bootstrapApplication(AppComponent, appConfig)`
- `app.config.ts` — `provideZoneChangeDetection` + mapeo de interfaces a implementaciones via `InjectionToken`. Registra extractores y providers como `multi: true` (METADATA_EXTRACTOR, LYRICS_PROVIDER, TRANSLATION_PROVIDER).
- `styles.scss` — import de `material-icons` y de `src/theme/_tokens.scss` (carga el tema). Reset base, `html/body`, scrollbar custom (todos vía var del tema).
- `app.component.ts` — inyecta `IAudioPlayer`, `IPlaybackOrchestrator`, `ISongRepository`, `ICacheStore`. Styles inline del shell en `styles`. `@HostListener` para teclado (Space, flechas, MediaSession), `toggleTheme()`/`isDarkTheme()` y selector de idioma (`setLanguage`).

### Dependencias principales
```json
{
  "@angular/core": "^19.2.0",
  "@angular/platform-browser": "^19.2.0",
  "@angular/router": "^19.2.0",
  "@angular/common": "^19.2.0",
  "@angular/forms": "^19.2.0",
  "music-metadata-browser": "^2.5.11",
  "idb": "^8.0.3",
  "material-icons": "^1.13.14",
  "rxjs": "~7.8.0"
}
```

## Flujo de información

```
Usuario (drag & drop / folder picker → .drop-zone)
  │
  ▼
FileLoaderComponent.processFiles()
  │  ├─ Lee archivos .mp3/.flac + .lrc
  │  ├─ Extrae metadatos vía IMetadataService → metadata.worker (slice 5MB; fallback chain)
  │  │    ├─ MusicMetadataBrowserExtractor (FLAC/MP3/AAC/OGG/WAV/WMA)
  │  │    └─ CoverArtExtractor (portada)
  │  ├─ Parsea LRC con parseLRC() (src/app/utils/lrc-utils.ts)
  │  └─ Crea objetos Song con URL.createObjectURL()
  │
  ▼
ICacheStore.saveSongs() (CacheService) ──► cache.worker (lee arrayBuffer, escribe IDB por lotes; fallback main)
  │                                              └─► IndexedDB (persistencia offline)
  │
  ▼
ISaveRepository.setSongs() (SongService) ──► BehaviorSubject<Song[]>
  │
  ├─► SongListComponent (filtra con <input>, ordena, muestra en <table>)
  ├─► LyricsDisplayComponent (muestra letras de selectedSong)
  │     └─ Si no hay letra local → ILyricsService.searchLyricsOnline()
  │           └─ LRCLIBProvider → LyricsOvhProvider (chain-of-responsibility)
  │
  ▼
Usuario (click en fila de canción)
  │
  ▼
IAudioPlayer.play(song, allSongs)
  │  ├─ Crea HTMLAudioElement desde song.url
  │  ├─ Resume AudioContext (await) y crea MediaElementSourceNode
  │  ├─ Conecta a AnalyserNode → destination
  │  ├─ Emite currentSong$, currentTime$, duration$
  │  └─ Inicia bucle requestAnimationFrame para frecuencia
  │
  ├─► SpectrogramComponent (lee IAudioAnalyzer.frequencyData$, renderiza en spectrogram.worker vía OffscreenCanvas, o main-thread como fallback)
  ├─► LyricsDisplayComponent (escucha IAudioPlayer.currentTime$, actualiza línea activa)
  └─► AppComponent (inyecta IAudioPlayer, IPlaybackOrchestrator, ISongRepository, ICacheStore)

Teclas rápido: Space (play/pause), ←/→ (seek ±5s), ↑/↓ (volumen ±0.05), MediaSession API
```

## Migraciones realizadas

### Principios SOLID (Julio 2026)
- **S**ingle Responsibility: Separación de `AudioService` en 3 interfaces (IAudioPlayer, IPlaybackOrchestrator, IAudioAnalyzer). Metadata y letras extraídos a servicios propios con extrators/providers. Utilidades puras extraídas a `src/app/utils/`.
- **O**pen/Closed: `IMetadataExtractor` y `ILyricsProvider` como interfaces extensibles vía multi-providers de Angular. Nuevos formatos/fuentes se agregan sin modificar código existente.
- **L**iskov Substitution: Todos los servicios implementan interfaces explícitamente. Componentes consumen `InjectionToken` → cualquier implementación es intercambiable.
- **I**nterface Segregation: 9 interfaces pequeñas y específicas en lugar de servicios monolíticos. Cada componente inyecta solo lo que necesita.
- **D**ependency Inversion: `app.config.ts` mapea interfaces abstractas a implementaciones concretas vía `InjectionToken`. Alto y bajo nivel dependen de abstracciones.

### Archivos creados (SOLID)
- `src/app/interfaces/` — 9 interfaces + `tokens.ts` con `InjectionToken`
- `src/app/services/lyrics/` — `LyricsService` + `LRCLIBProvider` + `LyricsOvhProvider`
- `src/app/services/metadata/` — `MetadataService` + `MusicMetadataBrowserExtractor` + `CoverArtExtractor`
- `src/app/utils/` — `lrc-utils.ts` (parseLRC, formatTime como funciones puras)

### Teming con CSS variables (Julio 2026)
- Todos los colores migrados a `design tokens` en `src/theme/_tokens.scss` (custom properties).
- Las componentes y el shell usan únicamente `var(--token)`, sin valores hex/rgb hardcodeados.
- Soporte global de temas con `data-theme` en el `<html>`: tema oscuro por defecto (default) y claro predefinido; temas personalizados añadiendo `[data-theme="custom"]` que re-define tokens.
- El visualizador es captado del mismo vocabulario de colores (`--rgb-*` leídos vía `getComputedStyle`), por lo que el espectrograma cambia con el tema.
- Toggle de tema en la cabecera (`theme-toggle`) que alterna claro/oscuro.

### Performance con Web Workers (Agosto 2026)
- **F1 — Quick wins**: paleta del espectrograma cacheada (`getComputedStyle` solo ante cambios de tema vía `MutationObserver`, no por frame); bucle rAF activo solo al reproducir y con panel visible (`requestAnimationFrame` gated); buffer de FFT reutilizado sin asignaciones por frame y sin doble suavizado; `ChangeDetectionStrategy.OnPush` en `SongListComponent`.
- **F2 — Metadata worker**: nuevo `metadata.worker.ts` parsea `music-metadata-browser` fuera del hilo principal (slice de 5MB transferible, timeout 15s, fallback a archivo completo y a la cadena de extractores). `music-metadata-browser` pasa de import estático a `import()` dinámico → bundle inicial ~633KB → ~320KB.
- **F3 — Espectrograma en worker**: `VizRenderer` (`viz-renderer.ts`) concentra la lógica de dibujo (bars/line/radial/blocks, mirror, peak dots, glow); `spectrogram.worker.ts` dibuja el FFT en un `OffscreenCanvas` transferido; el main solo envía `{freq, palette, mode, resize}`. Fallback automático a render main-thread si `transferControlToOffscreen` no está disponible (Safari < 16.4).
- **F4 — Cache worker**: nuevo `cache.worker.ts` lee `File.arrayBuffer()` y escribe IndexedDB por lotes con progreso; `CacheService.saveSongs` delega al worker (portadas leídas en main, `File` clonado) con fallback al camino main-thread ante error/timeout. Esquema compartido en `cache-db.ts`.

### Archivos creados (Performance)
- `src/app/services/metadata/metadata.worker.ts` — parseo de metadatos/portada en worker
- `src/app/services/spectrogram/` — `viz-renderer.ts` + `spectrogram.worker.ts` (render FFT en worker)
- `src/app/services/cache-db.ts` + `src/app/services/cache.worker.ts` — esquema IDB compartido y escritura en worker

### Soporte de idiomas, modos de letras y traducción (Agosto 2026)
- **Selector de idioma** en el header (junto a la barra de temas): `<select>` con icono `translate`, 6 idiomas (en/es/pt/fr/ja/ko), default `en`. Persistido en `localStorage` bajo `apollo.language` (`PreferencesService.loadLanguage/saveLanguage`). Válido como `LanguageCode` en `song.model.ts` y metadatos en `language.model.ts`.
- **Contrato estandarizado para APIs de letras**: `LyricsQuery` (artist, title, album?, lang?, duration?, fileName?, mode) reemplaza los parámetros posicionales en `ILyricsProvider.fetchLyrics` e `ILyricsService.searchLyricsOnline`. `LyricsService` resuelve `lang` desde las preferencias si no viene. `duration` mejora el match de `/api/get`. `fileName` habilita el fallback por nombre de archivo.
- **Toggle de modos de letra** en el panel: Original / Traducido (radio, solo uno activo). `LyricsMode` (`original | translated`).
  - **Original**: sin filtrado por idioma preferido (una canción JAP devuelve letra JAP). Prioridad: 1) `/api/get` exacto (rechazando resultados romanized `\(romantiz[ea]d\)`); 2) `/api/search` con scoring (`scoreRecord`: título/artista/álbum exactos, duración ±2s, bonus por letra sincronizada, penalización por álbumes ` - Single`/` - EP`, descartando instrumental/sin letras/mismatch estructural); 3) si todo falla y hay `fileName`, reintento con `artist - title` derivado del nombre de archivo (solo si difiere de la metadata).
  - **Traducido**: muestra la letra original junto a su traducción al idioma de preferencia; traduce línea a línea (LRC) o por párrafos (texto plano), en lote con caché en memoria.
- **Traducción gratuita**: nueva capa SOLID `src/app/services/translation/` — `ITranslationProvider`/`ITranslationService` + `TRANSLATION_PROVIDER` (multi). Providers: `GoogleGtxProvider` (primario, endpoint `translate.googleapis.com/translate_a/single?client=gtx`, sin clave, CORS ok) y `EdgeTranslateProvider` (fallback gratuito, `edge.microsoft.com`). `TranslationService` orquesta la cadena, cachea en memoria y trocea las líneas (batching) para reducir throttling. Aviso: GTX es gratis y sin clave pero Google puede throttle (429).
# Apollo's jukebox

Aplicación web progresiva (PWA) de karaoke que carga carpetas `.kar/` con archivos de audio y letras sincronizadas LRC.

---

## Características

- **Carga de carpetas** vía drag & drop o selector de archivos (`webkitdirectory`)
- **Soporte multi-formato**: FLAC, MP3, AAC, OGG, WAV
- **Metadatos automáticos**: título, artista, álbum, año, género, duración
- **Metadatos en Web Worker**: el parseo de `music-metadata-browser` (FLAC/MP3/AAC/OGG/WAV/WMA) corre fuera del hilo principal (slice de 5MB, con fallback automático)
- **Letras sincronizadas LRC** con línea activa destacada, scroll automático y smooth transition
- **Búsqueda online de letras** (LRCLIB → lyrics.ovh como fallback)
- **Carga manual** de archivos `.lrc`
- **Espectrograma en tiempo real** (FFT) con barras simétricas, mirror, peak dots, glow dinámico y 4 modos de visualización (barras, línea, radial, bloques)
- **Render en Web Worker** del espectrograma vía `OffscreenCanvas` (con fallback a hilo principal si el navegador no lo soporta, p.ej. Safari < 16.4)
- **Portada del álbum** extraída automáticamente de los metadatos del archivo y mostrada abajo del espectrograma
- **Cola de reproducción** con 4 modos: secuencial, aleatorio, repetir lista, repetir 1
- **Controles**: play/pause, anterior/siguiente, seek, volumen, now-playing
- **Atajos de teclado**: Space (play/pause), ←/→ (seek ±5s), ↑/↓ (volumen)
- **Media Session API**: compatible con teclas multimedia del sistema y controles de lockscreen
- **Caché offline** en IndexedDB — las canciones persisten entre sesiones
- **Escritura de caché en Web Worker**: los archivos se serializan y guardan en IndexedDB en segundo plano por lotes, con progreso y fallback al hilo principal
- **Lista de canciones** con búsqueda textual y ordenamiento por columnas (título, artista, álbum, año, género)

---

## Rendimiento

Las tareas pesadas se delegan a **Web Workers** (creados con `new Worker(new URL(...), { type: 'module' })`), por lo que esbuild genera chunks separados y el hilo principal queda libre:

| Worker | Tarea | Fallback |
|--------|-------|----------|
| `metadata-worker` | Parseo de metadatos + portada con `music-metadata-browser` (import dinámico, fuera del bundle inicial) | Cadena de extractores en main thread |
| `spectrogram-worker` | Dibujo del FFT en un `OffscreenCanvas` transferido | `VizRenderer` en main thread si no hay `transferControlToOffscreen` |
| `cache-worker` | Lectura de `arrayBuffer` y escritura en IndexedDB por lotes | Escritura directa en main thread |

Otros ajustes: la paleta de colores del espectrograma se cachea y refresca vía `MutationObserver` (sin `getComputedStyle` por frame), el bucle de animación se pausa fuera de reproducción o con el panel oculto, y el bundle inicial se redujo de ~633KB a ~320KB al diferir `music-metadata-browser`.

---

## APIs externas (letras)

| API | Endpoint | Formato | Prioridad |
|-----|----------|---------|-----------|
| **LRCLIB** | `GET https://lrclib.net/api/get?artist_name=&track_name=&album_name=` | JSON con `syncedLyrics` y `plainLyrics` | 1ª (intenta sincronizada) |
| **lyrics.ovh** | `GET https://api.lyrics.ovh/v1/{artist}/{title}` | JSON con campo `lyrics` (texto plano) | 2ª (fallback) |

Flujo: al cambiar de canción sin letra local → LRCLIB → si no encuentra → lyrics.ovh → si ninguna responde → mensaje "No se encontró letra".

---

## Requisitos

- **Node.js** >= 18
- **npm** >= 9
- Navegador moderno con soporte para:
  - Web Audio API (`AudioContext`, `AnalyserNode`)
  - IndexedDB
  - ES2022
  - Drag & Drop API

---

## Instalación e inicialización

```bash
# Clonar el repositorio
git clone <repo-url>
cd karaoke

# Instalar dependencias
npm install

# Iniciar servidor de desarrollo
ng serve

# Abrir en navegador
# http://localhost:4200/
```

### Comandos disponibles

| Comando | Descripción |
|---------|-------------|
| `ng serve` | Servidor de desarrollo con HMR |
| `ng build` | Build de producción en `dist/` |
| `ng test` | Ejecutar tests unitarios (Jasmine + Karma) |
| `ng watch` | Build en modo watch (development) |

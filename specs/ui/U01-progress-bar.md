# U01. Barra de progreso utilizable

## Archivos
Nuevo `components/seek-bar/` (usa `AUDIO_PLAYER`); `app.component.*` lo usa en lugar de `.seekbar`.

## Reglas
- `role="slider"`, `tabindex="0"`, `aria-label`, `aria-valuemin/max/now`, `aria-valuetext` con `formatTime`.
- Arrastre con pointer events; durante el arrastre muestra el tiempo destino y hace `seek` al soltar.
- `pointercancel` descarta el arrastre.
- Teclado: flechas ±5 s, Inicio, Fin. El atajo global no debe duplicar el salto (`stopPropagation`).
- Zona táctil de 44 px de alto aunque la línea visible sea delgada; pulgar siempre visible en táctil.
- En móvil ocupa una fila propia. Con duración 0, `aria-disabled` y sin `seek`.

## Tests
Clic, arrastre, cancelación, cada tecla, límites 0 y duración, duración 0, atributos ARIA.

## Aceptación
`audit.mjs U01` en verde.

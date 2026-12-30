# Mejoras de UI/UX

## Objetivo
Que la app se use bien con el pulgar en el móvil, aproveche tablet y escritorio, y conserve su identidad
(mismos temas y tokens). No es un rediseño visual.

## Línea base (build de main, Chromium, 2026-12-29)
| Tamaño | Problema medido |
|---|---|
| 360x740 | Barra de progreso de **6 px**: no se puede adelantar. Cabecera 143 px; barras 290 px (39 %). La letra empieza en y=697. |
| 740x360 | Las barras ocupan 176 px (49 %). |
| 820x1180 | Un botón de tema queda fuera de pantalla; la letra mide 328 px. |
| Táctil | Botones de fila de 17x17 px; volumen de 6 px de alto. |
| Todos | La barra de progreso es un `div` sin rol ni teclado. |

## Reglas comunes
- Un spec por PR, con la skill `implementar-spec`. Colores solo desde tokens. Sin dependencias de runtime.
- Textos nuevos en `I18N_KEYS` y en los 6 idiomas. Cobertura de branches del código nuevo >= 90 %.
- Antes y después: captura en los tamaños que el spec toca.
- Puntos de corte: móvil `<768`, tablet `768-1023`, escritorio `>=1024`; horizontal bajo `max-height: 500px`.

## Verificación
1. Tests Karma del spec y `bash .claude/skills/implementar-spec/scripts/verify.sh`.
2. Layout (solo specs con regla de auditoría):
   ```bash
   npm i --no-save playwright-core
   npm run build && CHROME_BIN=/ruta/chrome node specs/ui/audit/audit.mjs U01
   ```
`AGENTS.md` prohíbe E2E. La auditoría es **opcional**: no entra en `npm test`, CI ni `package.json`.
Si no la quieres, borra `audit/` y revisa los tamaños a mano.

La auditoría mide la vista Reproductor con canciones de prueba; no cubre la Lista, los diálogos ni temas.

## Orden (por impacto)
| Spec | Mejora | Depende de | Auditoría | Estado |
|---|---|---|---|---|
| U01 | Barra de progreso utilizable | - | U01 | [x] |
| U02 | Cabecera compacta | - | U02 | [x] |
| U03 | Controles al alcance del pulgar | U01, U02 | U03 | [x] |
| U04 | Touch targets and accessible names | U02, U03 | U04 | [x] |
| U05 | Letra primero en móvil | U03 | U05 | [ ] |
| U06 | Diseño de tablet | U02 | U06 | [ ] |
| U07 | Lista de canciones en móvil | U04 | - | [ ] |
| U08 | Estados vacíos y errores | - | - | [ ] |
| U09 | Legibilidad y accesibilidad | - | - | [ ] |
| U10 | Atajos y silencio | U01 | - | [ ] |
| U11 | Retomar donde quedaste | - | - | [ ] |
| U12 | Pantalla encendida con la letra | - | - | [ ] |

## Cruce con karaoke
`specs/karaoke/06-panel.md` pone el conmutador en `panel-viz`. Haz U05 antes: en móvil el karaoke irá dentro de
la pestaña "Portada" y la letra debe seguir visible encima o debajo; ajusta ese spec al implementarlo.

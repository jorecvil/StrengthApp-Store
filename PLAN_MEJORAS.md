# Plan de mejora — Strength Tracker

> **Plan maestro vivo.** Marca cada tarea cuando se complete. Cada fase deja la app en estado publicable.
> Fases 0–4 completadas ✅ (release v1.1.0) · **Plan completo F0–F8 implementado** (F1–F7 con commits propios; F8 documentado) · **Fase 5 abierta:** correcciones y usabilidad post-lanzamiento
> (backlog en [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md)).
> Migración v4: [`docs/MIGRACION-v4.md`](docs/MIGRACION-v4.md).

---

## FASE 0 — Cimientos y documentación (½ día) ✅

Objetivo: plan vivo, métricas de referencia y fixes cosméticos.

- [x] Reescribir `PLAN_MEJORAS.md` como plan maestro con estado por fase
- [x] Crear `docs/IA-ONDEVICE.md` (arquitectura, límites, fallback, privacidad)
- [x] `performance.mark()`/`measure` en `ui.render`, `analytics.getObservations` y `utils.save`
- [x] Contador de renders en `state.renderCount` (`data.js`)
- [x] Script `npm run perf` (medias de render/save/analytics)
- [x] `minify` + `sourcemap` en `scripts/build.js`
- [x] `theme-color` dinámico según tema (dark/light)
- [x] ESLint `no-unused-vars: error` (limpieza de imports/vars muertas)
- [x] `npm run verify` en verde

**Criterios de aceptación**
- `npm run verify` en verde
- Tamaño de `www/dist/app.js` ≤ 160 KB (minificado)
  - _Actualizado en Fase 4:_ **213 KB min / 53 KB gzip** (estimado original: 160 KB). El catálogo de ejercicios (40 KB), `ui.js` (100 KB) y las funciones F1–F5 empujaron el bundle. AAB final: **2,7 MB** con R8 + resource shrinking. De cara a futuro: partir `ui.js` y perezoso-cargar el catálogo.
- Baseline de rendimiento imprimible con `npm run perf`

---

## FASE 1 — Fluidez: rendimiento incremental (2–3 días) ✅

Objetivo: escribir series y navegar se siente instantáneo, sin reescribir la UI.

### 1.1 Analytics: O(n²) → O(n) con caché invalidable
- [x] `buildIndex(db)` que recorre el DB una sola vez (observations, exposures, variants, records)
- [x] Caché invalidada por `modified_at` + contador de mutaciones
- [x] `intensityReferences` (`analytics.js`) y historial (`ui.js`) usan el índice

### 1.2 Guardado con debounce + dirty flag
- [x] `utils.save` con `debounce 400ms` + `flush()` en `visibilitychange`/`pagehide`
- [x] `quotaCheck` solo si supera umbral (no en cada tecla)
- [x] `backup.auto` solo tras inactividad o cierre de sesión (nunca en el debounce)
- [x] `migrateSchema` solo en `load`, no en el hot path

### 1.3 Render parcheado por vista
- [x] Si `state.view` no cambia, no limpiar `#app` completo
- [x] Tras `updateSet`: parchear solo badge `X/Y Sets` y celda de la serie

### 1.4 Listas paginadas
- [x] Semanas, variantes de historial, observaciones, récords: paginado de 20 en 20
- [x] Temporadas: buscador en lista de prioridades

**Criterios de aceptación**
- Renders/acción ≤ 1
- `save` no bloquea > 50 ms
- Historial < 300 ms con 738 ejercicios reales
- `npm run verify` en verde

---

## FASE 2 — Manejabilidad: UX de edición y control (3–4 días) ✅

Objetivo: eliminar `prompt/confirm/alert` y dar control real.

- [x] Sistema de modales/formularios reutilizable (label + validación inline)
- [x] Editar título/fecha/objetivo de sesión
- [x] Editar notas y `recommendations` de ejercicio
- [x] Renombrar/eliminar ejercicio ad-hoc
- [x] Duplicar serie + “usar último set válido”
- [x] Temporizador de descanso (60/90/120 s, pausa, vibración, wake lock)
- [x] Preview de importación (resumen + avisos) antes de confirmar
- [x] Buscador en Historial y Planes
- [x] Swipe-back desde borde izquierdo (sin afectar inputs/modales)
- [x] Quitar `user-scalable=no`; `role="status"` en toast; Escape cierra solo el modal superior
- [x] Haptics en set completado y fin de sesión
- [x] Test grep: cero `prompt(`/`confirm(`/`alert(` en `www/js`

**Criterios de aceptación**
- Cero diálogos nativos
- Temporizador funciona con wake lock
- Importación siempre previsualizable
- `npm run verify` en verde

---

## FASE 3 — Potencia: IA on-device con Gemini Nano (4–6 días) ✅

Objetivo: inteligencia sin salir del móvil (Pixel 11 Pro y compatibles), con fallback automático.
Detalle técnico en [`docs/IA-ONDEVICE.md`](docs/IA-ONDEVICE.md).

### 3.1 Integración base
- [x] `npm i @capacitor/local-llm && npx cap sync`
- [x] `android/variables.gradle`: `minSdkVersion = 28`
- [x] Módulo `www/js/ai.js`: `isAIAvailable()`, `aiPrompt()`, `state.aiSupported`
- [x] Badge “IA local” / “IA no disponible” en Home
- [x] Try/catch en todo → fallback al copy/paste actual

### 3.2 Features (orden de valor/esfuerzo)
- [x] **F1** Sugerencia de carga (historial + RIR → número)
- [x] **F2** Canonicalizador (nombre libre → id canónico del catálogo)
- [x] **F3** Recomendaciones de ejercicio (1–2 frases)
- [x] **F4** Insights de la semana (métricas → párrafo)
- [x] **F5** Generación de rutina por sesiones (loop, ≤256 tokens/llamada, valida con `validate.js`)

### 3.3 Prompt on-device
- [x] `LOCAL_LLM_SYSTEM` compacto (~40 líneas, delimitadores `##`, few-shot, solo JSON)
- [x] `LLM_PROMPT_TEMPLATE` se mantiene para flujo manual externo

### 3.4 Privacidad y documentación
- [x] Sección IA on-device en `docs/privacy.md` y `play-assets/PRIVACY.md`
- [x] Matriz de soporte de dispositivos en `docs/IA-ONDEVICE.md`

**Criterios de aceptación**
- En Pixel 11 Pro: F1–F3 funcionan en modo avión
- JSON de F5 pasa `validate.json` o se descarta con mensaje claro
- En dispositivo no soportado: cero crashes, UI explica el fallback
- Tests de `ai.js` con mock del plugin

---

## FASE 4 — Madurez: build, tests y release (2 días) ✅

- [x] Release Android: `minifyEnabled true` + `shrinkResources true` + reglas R8 en `proguard-rules.pro` (Capacitor, Gson, ML Kit GenAI)
- [x] `versionCode`/`versionName` automáticos desde `package.json` (`1.1.0` → `10100`), con tarea `:app:printVersion` para CI
- [x] Tests nuevos: `test_analytics_cache`, `test_save_debounce`, `test_preview_import`, `test_regression_extra` (+ `ai_fallback` de Fase 3 y grep de `prompt(` de Fase 2)
- [x] CI job `release` con AAB firmado: verifica `npm run sync`, comprueba que la etiqueta coincide con `package.json` y valida la versión compilada (`secrets`: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_PASSWORD`)
- [x] Checklist Play P0: firma, ficha, privacidad y `allowBackup` (+ `dataExtractionRules`) → `docs/RELEASE.md`
- [x] `tests/test_security_merge.js` huérfano eliminado; sus aserciones únicas portadas a `tests/test_regression_extra.mjs`
- [x] Unificar paleta CSS: `styles.covae.css` fusionada en `styles.css` (COVAE + tipografía del sistema, sin Google Fonts) y hoja eliminada

**Criterios de aceptación**
- AAB firmado instalable ✓ (`app-release.aab` 2,7 MB, R8 activo)
- Checklist P0 cerrado ✓ (`docs/RELEASE.md`)

---

## FASE 5 — Post-lanzamiento: correcciones y usabilidad (abierta)

> Backlog derivado de [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md). La secuencia
> detallada, estimaciones y gates están en
> [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md)
> (**H1 y bugs H2 P2/P3 ejecutados; T-02 pendiente de la clave de firma; UX core
> T-30…T-41 en curso**). No bloquea el primer envío salvo los puntos marcados
> como **pre-release**.

### 5.1 Pre-release (cerrar antes de subir el AAB)

- [x] **P1** Fallback de periodo en Análisis cuando no hay temporada activa (`data.js`, `analytics.js`) — T-04
- [x] **P1** Comprobar `utils.save` en "Sobrescribir todo" (`actions.js`) y en `finishConflictResolution` — T-05/T-06
- [x] **P0** Ignorar `android/keystore/` y `android/keystore.properties*` en `.gitignore` — T-01
- [ ] **P0** Upload key real + secrets de GitHub — T-02 (pendiente)
- [x] Commitear fases A–E, analítica y tests — T-03

### 5.2 Primera actualización (semana 1)

- [x] **P2** Numeración de semana = `max(week_number) + 1` tras borrados — T-10
- [x] **P2** Temporizador: parar al salir de la vista/finalizar sesión; barra en Semana/Sesión — T-07 (configurable queda en 5.3)
- [x] **P2** Bloquear `toggleComplete` en sesión completada — T-11
- [x] **P2** Reabrir una sesión completada con confirmación — T-31
- [x] **P2** Búsqueda: resetear página y conservar la posición del cursor — T-12
- [x] **P2** Limpiar `input.value` tras importar para permitir reelegir el mismo archivo — T-13
- [x] UX: borrar serie individual + undo — T-30
- [x] UX: contexto del plan en el modal de serie — T-33
- [x] UX: cronómetro de sesión y cierre de modales tocando fuera — T-35/T-38
- [x] Tests de los huecos: numeración, sesión bloqueada, reapertura, borrado/undo, búsqueda, archivos, versión, assets, UI P3, formularios y confirms (40 suites en total tras F1–F7)

### 5.2b Plan completo F0–F8 (2026-10)

- [x] **F0** Baseline, fixtures y red de seguridad
- [x] **F1** Importación tolerante de semana/backup/día, archivos y portapapeles
- [x] **F2** Identidad de variantes, catálogos v4 y migración aditiva con copia previa
- [x] **F3** Alta manual de ejercicio/máquina y corrección de “Ad-hoc”
- [x] **F4** Adherencia por claves, intensidad histórica, `set_index`, e1RM bruto y etiquetas
- [x] **F5** Export/import de día con preview, destino y protección del origen
- [x] **F6** Auto-agenda local, solo huecos, fechas inline editables y borrables
- [x] **F7** Calendario mensual de planificado/completado/fuera de plan/vencido
- [x] **F8** Verify/perf, 40 suites, CHANGELOG, migración v4 y release notes
- [ ] **F8** QA manual Android (dispositivo físico) — bloqueada
- [ ] **F8** Bundle: aceptar excepción o abrir reducción — decisión pendiente
- [ ] **T-55/T-74** Multi-semana y E2E Android — fuera de alcance

### 5.3 Medio plazo

- [ ] Editar metadatos de semana y borrar/duplicar/mover sesiones
- [ ] Temporizador configurable (auto-inicio, duración recordada, sonido)
- [x] Exportar/importar un día completo con preview y destino (F5)
- [ ] Exportar BD completa + "crear backup ahora"; importar varias semanas (T-55)
- [ ] Historial con orden/filtros
- [x] Agenda con `scheduled_date`, auto-programación no destructiva y calendario mensual (F6/F7)
- [x] Catálogos personalizados persistentes y alta manual guiada (F2/F3)
- [x] Adherencia, intensidad histórica, `set_index`, e1RM bruto y `last_30_days` (F4)
- [x] Accesibilidad base: `aria-label`/`aria-pressed` en timer, tema, export y checks — T-21 (QA TalkBack pendiente)
- [x] Tema sin FOUC: aplicar el tema antes del primer pintado — T-22 (opción "Sistema" en T-41)
- [ ] Partir `ui.js`/`actions.js` y añadir E2E de Android (T-74)
- [ ] Diferidos ya conocidos: B.8 (merge por serie), E.2, E.6; validar F1–F3 en dispositivo físico
- [ ] Reducir bundle o aceptar la excepción documentada (276 464 B min / 70 143 B gzip -9)

---

## Orden de ejecución

```
Fase 0 ✅ → Fase 1 ✅ → Fase 2 ✅ → Fase 3 ✅ → Fase 4 ✅
 doc+perf     fluidez      UX         Gemini Nano   release
```

**Esfuerzo total estimado: 12–16 días**

---

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| `@capacitor/local-llm` experimental | Fijar versión; try/catch; fallback clipboard siempre visible |
| Salida limitada a 256 tokens | Generación por sesiones/bloques; F1–F4 como núcleo |
| `minSdk` 24→28 pierde Android 7/8 | Decisión conscienta; documentar en changelog |
| AICore ausente en algunos compatibles | `systemAvailability()` + UI honesta |
| IA no corre en background | Generar solo en foreground |
| JSON generado de baja calidad | `validate.js` + catálogo como red de seguridad + preview |
| Parchear mal la UI | Mantener `ui.render` completo como fallback |

---

## Criterios globales de aceptación

1. **Potente:** en Pixel 11 Pro sugiere cargas y genera rutinas sin internet, con validación estricta.
2. **Fluida:** ≤1 render por acción · guardado no bloquea · Historial < 300 ms con 738 ejercicios.
3. **Manejable:** cero diálogos nativos · edición completa · temporizador · preview de import · buscador.
4. **Seguro:** offline-first · `npm run verify` en verde · IA nunca rompe la app.
5. **Documentado:** este plan vivo · `docs/IA-ONDEVICE.md` · privacidad actualizada.

---

## Cambios pendientes de decisión

_✅ Resueltos en Fase 4:_
- ~~Firma de Play (upload key propia)~~ → se mantiene `keystore.properties`/upload-key local, documentado en `docs/RELEASE.md`
- ~~Política de `allowBackup`~~ → `allowBackup="true"` **+ `dataExtractionRules`** (solo se excluyen `Cache/` y `code_cache/`; la BD de entrenamiento sí se respalda)
- ~~Unificar `styles.css` + `styles.covae.css`~~ → fusionado en `styles.css` (paleta COVAE, tipografía del sistema, sin Google Fonts); hoja eliminada

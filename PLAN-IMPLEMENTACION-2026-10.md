# Plan de implementación — Hallazgos de la auditoría (oct. 2026)

**Fecha:** 2026-10-23 · **Origen:** [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md) · **Estado:** **F0–F7 implementadas y verificadas; F8 documentado. Pendientes: T-02 (firma), QA manual Android, aceptación de la excepción de bundle y UX T-32/T-34/T-36/T-37/T-41**
**Alcance:** convertir los hallazgos P0/P1/P2/P3/P4 y las 28 mejoras UX en tareas ejecutables, con orden, criterios de aceptación, tests y verificación.

> **Plan completo 2026-10:** [`PLAN-COMPLETO-2026-10.md`](PLAN-COMPLETO-2026-10.md) — integra importación robusta, variantes/catálogos, creación manual, estadísticas, día/sesión, agenda y calendario. El detalle de importación está en [`PLAN-IMPORTACION-ROBUSTA.md`](PLAN-IMPORTACION-ROBUSTA.md).

> **Regla de oro:** este documento no autoriza a tocar código. La implementación
> empieza por `T-01` solo cuando el propietario dé el visto bueno. Cada tarea debe
> entrar con su test (si aplica), pasar `npm run verify` y actualizar su estado aquí.

---

## 0. Estado de ejecución (2026-10-22)

| Tarea | Estado | Evidencia |
|---|---|---|
| `T-01` Ignorar material de firma | ✅ Hecha | `.gitignore` + `git check-ignore` |
| `T-02` Firma real + secrets | ⏳ Pendiente | Requiere clave y contraseñas del propietario |
| `T-03` Commitear trabajo pendiente | ✅ Hecha | 3 commits de recuperación (`2461c69`, `21c800e`, `117e70f`, `230a43d`) |
| `T-04` Periodo efectivo de analítica | ✅ Hecha | `effectivePeriod` + `test_analytics_periods.mjs` |
| `T-05` Restore-replace con fallo de cuota | ✅ Hecha | test P1-2 en `test_data_integrity.mjs` |
| `T-06` Cierre de conflictos con fallo de cuota | ✅ Hecha | test P1-3 + reintento |
| `T-07` Ciclo de vida del timer | ✅ Hecha | `test_rest_timer.mjs` |
| `T-08` CHANGELOG + cierre documental | ✅ Hecha | `CHANGELOG.md`, status/auditoría/plan |
| `T-10`…`T-13` bugs P2 de H2 | ✅ Hechas | `test_week_numbering`, `test_session_lock`, `test_search_state`, `test_file_input` |
| `T-14`…`T-24` bugs P3 de H2 | ✅ Código y tests | 11/12 P3 (P3-5 pasa a H3/T-51) + 5 suites nuevas; T-16/T-21/T-22 pendientes de QA manual |
| `T-30`…`T-31` UX core inicial | ✅ Código y tests | `test_set_delete.mjs`, `test_session_reopen.mjs` y botones en UI |
| `T-33`, `T-35`, `T-38` UX core | ✅ Código y tests | Contexto de serie, cronómetro y cierre de modales cubiertos en `test_ui_p3.mjs` |

**Verificación actual (2026-10-23):** `npm run verify` exit 0 con **40 suites**; `npm run perf` render 0,37 ms / save 1,19 ms (sin regresión > 20 %); bundle 276 464 B min / 70 143 B gzip -9 (excepción documentada). F0–F7 implementadas; F8 documentado. Para publicar faltan T-02, QA manual Android y aceptar/reducir el bundle; para cerrar H2 completo faltan T-32/T-34/T-36/T-37/T-41.

### 0.1 Plan completo F0–F8 (oct. 2026)

| Fase | Estado | Evidencia |
|---|---|---|
| **F0** Baseline | ✅ | 30 suites, perf y bundle de referencia |
| **F1** Importación robusta | ✅ `47af47a` | Parser tolerante, archivos/portapapeles, backups vacíos |
| **F2** Variantes y catálogos | ✅ `f073d94` | `exerciseCatalog`, schema v4, `db.catalogs`, remapeo |
| **F3** Alta manual | ✅ `2ad957c` | Selector, creación, IDs custom, corrección Ad-hoc |
| **F4** Estadísticas | ✅ `6845112` | Adherencia, intensidad histórica, `set_index`, e1RM bruto |
| **F5** Día/sesión | ✅ `481b628` | Export/import, preview, destino, origen intacto |
| **F6** Agenda | ✅ `3b541a8` | Auto-agenda local, solo huecos, fechas editables |
| **F7** Calendario | ✅ `44745f1` | Planificado/completado/fuera de plan/vencido |
| **F8** Cierre | ✅ Docs / ⏳ QA | Verify/perf, migración v4, release notes, bundle documentado |

**Fuera de alcance / diferido:** T-02 (firma), T-55 (multi-semana), T-74 (E2E Android), P3-5/T-51 (reporte in-app completo), refactor de `ui.js`/`actions.js`, i18n y PWA.

**Migración v4:** [`docs/MIGRACION-v4.md`](docs/MIGRACION-v4.md). **Bundle:** excepción documentada; el gate original de 62 000 B gzip no se cumple (ver [`PLAN-COMPLETO-2026-10.md`](PLAN-COMPLETO-2026-10.md) §11).

---

## 1. Decisiones de alcance

Se proponen **tres hitos** para no mezclar el desbloqueo del release con refactors o features:

| Hito | Versión | Objetivo | Alcance | Esfuerzo | Criterio de salida |
|---|---|---|---:|---:|---|
| **H1 — Desbloqueo** | `v1.1.0` | Poder publicar con seguridad | P0-1, P0-2, P1-1…P1-3, P2-2, commit del trabajo, CHANGELOG | **2–3 días** | AAB firmado con clave real + `verify` verde + árbol limpio |
| **H2 — Estabilización** | `v1.1.1` | Quitar rozamientos y bugs P2/P3 | P2-1, P2-3…P2-5, P3-1…P3-12 (P3-5 → T-51), UX-1…UX-6, UX-16…UX-21 | **8–10 días** | 40 suites verdes + QA manual en dispositivo |
| **H3 — Madurez** | `v1.2.0` | Producto y deuda técnica | UX-7…UX-15, UX-22…UX-28, P4-1…P4-6, refactor `ui.js` | **15–20 días** | E2E Android + cobertura de vistas + bundle estable |

**Decisión D-01:** el refactor de `ui.js`/`actions.js` **no** entra en H1 ni H2. Se planifica en H3 para no arriesgar el release.

---

## 2. Mapa de trazabilidad

| Hallazgo | Tarea | Hito | Prioridad |
|---|---|---|---|
| P0-1 keystore de prueba sin ignorar | `T-01` | H1 | Bloqueante |
| P0-2 firma de producción | `T-02` | H1 | Bloqueante |
| Árbol de trabajo sucio | `T-03` | H1 | Bloqueante |
| P1-1 Análisis vacío sin temporada | `T-04` | H1 | Alta |
| P1-2 restore "replace" falso éxito | `T-05` | H1 | Alta |
| P1-3 merge falso éxito | `T-06` | H1 | Alta |
| P2-2 timer fuera de vista | `T-07` | H1 | Alta (UX crítica) |
| Documentación de release/CHANGELOG | `T-08` | H1 | Media |
| P2-1 numeración de semanas | `T-10` | H2 | Media |
| P2-3 sesión bloqueada | `T-11` | H2 | Media |
| P2-4 búsqueda/paginación | `T-12` | H2 | Media |
| P2-5 reelegir archivo | `T-13` | H2 | Media |
| P3-1…P3-12 (P3-5 → T-51) | `T-14`…`T-24` | H2 | Baja |
| UX-1 borrar serie/undo | `T-30` | H2 | Alta |
| UX-2 reabrir sesión | `T-31` | H2 | Alta |
| UX-3 timer configurable | `T-32` | H2 | Alta |
| UX-4 contexto en modal | `T-33` | H2 | Alta |
| UX-5 siguiente serie | `T-34` | H2 | Media |
| UX-6 cronómetro de sesión | `T-35` | H2 | Media |
| UX-16…UX-21 | `T-36`…`T-41` | H2 | Media |
| UX-7…UX-15, UX-22…UX-28 | `T-50`…`T-66` | H3 | Media/baja |
| P4-1…P4-6 | `T-70`…`T-75` | H3 | Baja |

---

## 3. Hito 1 — Desbloqueo del release (`v1.1.0`)

### Fase 0 — Higiene y firma

#### T-01 · Ignorar material de firma de prueba
- **Hallazgo:** P0-1.
- **Ficheros:** `.gitignore`, `docs/RELEASE.md`, `EXPLICACION.md`.
- **Cambio propuesto:**
  ```gitignore
  android/keystore/
  android/keystore.properties*
  !android/keystore.properties.example
  ```
- **Verificación:**
  ```bash
  git check-ignore -v android/keystore/strengthapp-test.jks
  git check-ignore -v android/keystore.properties.test
  git status --short        # no deben aparecer
  ```
- **DoD:** las dos rutas quedan ignoradas; si alguna llegara a estar rastreada, `git rm --cached` (hoy no lo están).
- **Estimación:** 0,1 d. **Dependencias:** ninguna.

#### T-02 · Generar y configurar la firma real
- **Hallazgo:** P0-2.
- **Pasos:**
  1. Generar upload key **fuera del repo** (p. ej. `~/keys/strengthapp-upload.jks`), alias `strengthapp`, RSA 2048, validez 10 000 días.
  2. Crear `android/keystore.properties` (gitignored) apuntando a esa clave.
  3. Guardar copia en gestor de contraseñas + copia offline.
  4. Configurar `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_PASSWORD` en GitHub Secrets.
  5. Compilar AAB y verificar firma:
     ```bash
     cd android && ./gradlew bundleRelease
     jarsigner -verify -verbose -certs app/build/outputs/bundle/release/app-release.aab
     keytool -list -v -keystore ~/keys/strengthapp-upload.jks
     ```
- **DoD:** AAB firmado con huella distinta a la de test; secrets presentes; recuperación documentada.
- **Estimación:** 0,5 d (sin contar la creación de la cuenta de Play). **Dependencias:** T-01.

#### T-03 · Commitear el trabajo pendiente
- **Hallazgo:** árbol sucio (44 M + 26 ??).
- **Estrategia:** revisar `git diff` por bloques y crear commits lógicos, no uno gigante:
  1. `chore(build): empaquetado release y prune de assets` (fase A).
  2. `fix(data): integridad de import/merge/backups` (fase B).
  3. `fix(ui): parches de series, búsqueda y tema` (fase C).
  4. `fix(errors): manejo de errores silenciosos` (fase D).
  5. `perf(analytics): caché y render` (fase E).
  6. `feat(analytics): analítica y temporadas`.
  7. `test: nuevas suites y regresiones`.
  8. `docs: estado, auditoría y plan`.
- **Verificación:** `npm run verify` antes de cada commit; `git status` limpio al final.
- **DoD:** árbol limpio; historial legible; sin material de firma.
- **Estimación:** 0,5 d. **Dependencias:** T-01.

---

### Fase 1 — Integridad de datos y analítica

#### T-04 · Periodo efectivo de analítica
- **Hallazgo:** P1-1 (`data.js:25`, `analytics.js:166-174`).
- **Cambio propuesto:** añadir en `analytics.js`:
  ```js
  effectivePeriod: (period, seasons = {}) => {
      if (period === 'active_season' && !Object.values(seasons).some(s => !s.end_date)) return 'last_30_days';
      if (period?.startsWith('season:') && !seasons[period.slice(7)]) return 'all_time';
      return period || 'all_time';
  }
  ```
  `renderAnalytics` calcula `const period = analytics.effectivePeriod(state.analyticsPeriod, db.seasons)` y lo usa para la caché, `periodBounds` y el `<option selected>`. No mutar el estado durante el render (evita bucles).
- **Tests:** nueva `tests/test_analytics_periods.mjs`:
  - sin temporadas → `last_30_days`;
  - temporada activa → `active_season`;
  - `season:<id>` inexistente → `all_time`;
  - `summarize` con periodo efectivo devuelve observaciones reales.
- **DoD:** instalación limpia con una sesión completada muestra métricas en Análisis; test verde.
- **Estimación:** 0,5 d.

#### T-05 · Comprobar el guardado en "Sobrescribir todo"
- **Hallazgo:** P1-2 (`actions.js:972-988`).
- **Cambio propuesto:**
  ```js
  const saved = utils.save(data, null, true);
  if (!saved) {
      ui.toast('⚠️ No se pudo restaurar: almacenamiento lleno');
      return;                 // no setDb, no toast de éxito, no goHome
  }
  const newDb = utils.load();
  setDb(newDb);
  ```
  Mantener el modal abierto para reintentar.
- **Tests:** extender `tests/test_data_integrity.mjs`: mock de `writeNow`/cuota que devuelve `false`; assert que `getDb()` no cambia, no hay toast de éxito y el modal sigue.
- **DoD:** mismo comportamiento que `backup.restore` (H2).
- **Estimación:** 0,25 d.

#### T-06 · Comprobar el guardado al cerrar conflictos
- **Hallazgo:** P1-3 (`actions.js:1044-1049`).
- **Cambio propuesto:** construir una copia antes de mutar y persistir solo si el guardado funciona:
  ```js
  const nextData = { ...getDb(), weeks: state.pendingMergeData, seasons: state.pendingMergeSeasons || getDb().seasons };
  const saved = utils.save(nextData, backup.auto, true);
  if (!saved) {
      ui.toast('⚠️ No se pudo guardar la fusión: almacenamiento lleno');
      return;                 // conservar conflictQueue/pendingMergeData y el modal
  }
  setDb(nextData);
  ```
- **Tests:** extender `test_data_integrity.mjs`: cuota llena → BD en memoria sin cambios, cola intacta, sin "✓ Fusión completada".
- **DoD:** no hay estado parcial ni falso éxito.
- **Estimación:** 0,5 d.

---

### Fase 2 — Timer y cierre del release

#### T-07 · Ciclo de vida del temporizador (subconjunto de release)
- **Hallazgo:** P2-2 (`actions.js:783/819`, `ui.js:684`).
- **Cambio propuesto (mínimo, sin configuración todavía):**
  1. `actions.goHome` y `actions.finishSession` llaman a `restTimer.stop()`.
  2. `renderSession` incluye `ui.renderTimerBar()` y `ui.bindTimerBar()` (idempotente).
  3. Mantener el timer al navegar sesión ↔ ejercicio (comportamiento deseado).
  4. Comprobar que `stop()` libera el wake lock y que no se emite vibración tras salir.
- **Tests:** nueva `tests/test_rest_timer.mjs`:
  - start/pause/resume/finish/stop y formato;
  - `goHome` detiene y libera wake lock;
  - `finishSession` detiene;
  - doble `bindTimerBar` no duplica listeners.
- **DoD:** no hay vibración ni wake lock huérfano fuera del entrenamiento.
- **Estimación:** 0,5 d.

#### T-08 · CHANGELOG y cierre documental de H1
- **Ficheros:** `CHANGELOG.md` (nuevo), `docs/RELEASE.md`, `status.md`.
- **Contenido:** `1.1.0` con analítica/temporadas, IA on-device, empaquetado, correcciones; sección "Pendiente" con H2/H3.
- **DoD:** `README`/`status` apuntan al plan; conteos de suites correctos.
- **Estimación:** 0,25 d.

### Gate de salida H1

```bash
npm run verify     # 17+ suites, exit 0
npm run perf       # sin regresión > 20 %
git status         # limpio
```

- [ ] AAB firmado con clave real y `jarsigner -verify` OK.
- [ ] Instalación limpia: Análisis muestra datos sin temporada.
- [ ] Restore con cuota simulada no muestra falso éxito.
- [ ] Tag `v1.1.0` creado tras el gate.

---

## 4. Hito 2 — Estabilización y UX core (`v1.1.1`)

### 4.1 Bugs P2/P3 (T-10…T-24)

| Tarea | Hallazgo | Cambio y test | Est. |
|---|---|---|---:|
| `T-10` | P2-1 | Helper `logic.nextWeekNumber(db)` con `max(week_number)+1`; usar en `createManualWeek` y rutina IA. Test `test_week_numbering.mjs` (borrar intermedia → sin duplicados). | 0,25 |
| `T-11` | P2-3 | Ocultar `toggleComplete` si `locked` **y** guard en `logic.toggleComplete` (defensa en profundidad). Test `test_session_lock.mjs`. | 0,25 |
| `T-12` | P2-4 | Al cambiar consulta: `planesPage/historyPage = 0`; conservar `selectionStart/End` al repintar. Test de estado (sin DOM). | 0,5 |
| `T-13` | P2-5 | `input.value = ''` tras leer el archivo y en `onerror`. Test manual + unitario del handler. | 0,1 |
| `T-14` | P3-1 | Botón "4" histórico separado de "4+"; solo 4+ se marca si `rir_is_open_ended`. Test de render (`test_ui_p3.mjs`). | 0,25 |
| `T-15` | P3-2 | `APP_VERSION` en `config.js`; test que compara con `package.json`; log usa la constante. | 0,1 |
| `T-16` | P3-3 | Quitado `<script src="capacitor.js">`; Capacitor inyecta `native-bridge.js` desde el WebView. Test estático de assets + **QA Android pendiente**. | 0,25 |
| `T-17` | P3-4 | Estado `unknown` → "Comprobando IA…" con `aria-live`; sin parpadeo. Cubierto en `test_ui_p3.mjs` y `test_ai_fallback.mjs`. | 0,1 |
| `T-18` | P3-6 | BOM `\uFEFF` en CSV y fallback a portapapeles + toast si falla el share nativo. Extender `test_regression_extra.mjs`. | 0,25 |
| `T-19` | P3-7 | `session_id: utils.uuid()`, título con "(Importada)". Test de merge/export/reimport. | 0,1 |
| `T-20` | P3-8 | Resolver el `confirm` pendiente antes de abrir otro modal. Test de promesa. | 0,1 |
| `T-21` | P3-9 | Lote base de `aria-label`/`aria-pressed` (timer, tema, export, checks) + test estático. **QA con TalkBack pendiente**. | 0,5 |
| `T-22` | P3-10 | Script inline al inicio del body que aplica el tema guardado antes de pintar; sin `class="dark"` fijo y `color-scheme` sincronizado. Test estático + QA visual. | 0,25 |
| `T-23` | P3-11 | Preview de importación: lista de ejercicios por sesión y avisos (equipo desconocido, carga 0). Test de preview. | 0,5 |
| `T-24` | P3-12 | `validateFormField` valida números con `validate.number` y `min/max`; error inline en vez de fallback silencioso a 45. Test `test_form_validation.mjs`. | 0,5 |

### 4.2 UX core de entrenamiento (T-30…T-41)

| Tarea | Mejora | Enfoque técnico | Est. |
|---|---|---|---:|
| `T-30` | UX-1 Borrar serie + undo | `logic.deleteSet`/`insertSet` con reindexado; acción `deleteSet`, toast "Deshacer" de 6 s y copia en memoria. Tests de borrado/undo y modo solo lectura. | 1,0 |
| `T-31` | UX-2 Reabrir sesión | `logic.reopenSession` → `status: 'in_progress'`, `completed_at: null`, conserva `started_at`; botón con confirmación. Tests de lógica y acción. | 0,5 |
| `T-32` | UX-3 Timer configurable | Preferencias en `db.settings` (`restAutoStart`, `restDefaultSeconds`, `restSound`); barra global; sonido con WebAudio (sin assets); migración de esquema o defaults tolerantes. Tests de settings y timer. | 1,5 |
| `T-33` | UX-4 Contexto en modal | Mostrar plan objetivo, último set del historial y 1RM en `renderSetModal`; cargar de `analytics` ya cacheado. Test de contenido si hay DOM mock. | 0,75 |
| `T-34` | UX-5 Siguiente serie | Botón que guarda y reabre el modal en `setIndex+1`; sin duplicar lógica de guardado (extraer `persistSet`). | 0,5 |
| `T-35` | UX-6 Cronómetro de sesión | Mostrar tiempo desde `started_at` en `renderSession`; actualizar cada 30 s o al volver a primer plano; parar al finalizar. | 0,5 |
| `T-36` | UX-16 Indicador de guardado | `utils.save` expone estado (`saving/saved/error`) en `state.saveState`; indicador discreto en header. Cuidado con renders: actualizar por DOM, no re-render completo. | 0,5 |
| `T-37` | UX-17 Cambios sin guardar | `ui.closeForm`/`closeModal` comparan valores y piden confirmación si hay cambios. | 0,5 |
| `T-38` | UX-18 Cerrar tocando fuera | Extender `closeOnOverlay` a confirm/form/preview (sin cerrar si hay formulario sucio). | 0,25 |
| `T-39` | UX-19 Preview enriquecido | Fusionar con T-23: nombres, equipos y avisos por ejercicio. | 0,25 |
| `T-40` | UX-20 Accesibilidad completa | Fusionar con T-21: foco, `aria-*`, contraste, tamaños táctiles, navegación por teclado. Auditoría con TalkBack + axe DevTools. | 1,0 |
| `T-41` | UX-21 Tema automático | Fusionar con T-22: opción "Sistema" además de claro/oscuro; escuchar `matchMedia`. | 0,25 |

### Gate de salida H2

- `npm run verify` con **40 suites** (actual; el mínimo del gate era 24).
- `npm run perf` sin regresión.
- QA manual en Android real (con y sin Gemini Nano) y web.
- Sin diálogos nativos (test existente) y sin handlers inline.
- Revisión de accesibilidad con TalkBack.

---

## 5. Hito 3 — Madurez (`v1.2.0`)

### 5.1 Producto (T-50…T-66)

| Tarea | Mejora | Notas | Est. |
|---|---|---|---:|
| `T-50` | UX-7 Reordenar/mover/duplicar | Mover ejercicios dentro de sesión, sesiones entre semanas; duplicar semana/sesión con IDs nuevos. Tests de integridad. | 2,0 |
| `T-51` | UX-8 Reporte in-app | Vista de reporte JSON formateada con botón "Descargar"; deja de expulsar a Inicio. | 1,0 |
| `T-52` | UX-9 Precargar última sesión | Al añadir ejercicio, sugerir reps/kg/RIR del último set válido. | 0,5 |
| `T-53` | UX-10 Calculadora de discos/warm-up | Componente opcional; no bloquea guardado. | 1,0 |
| `T-54` | UX-11 Export BD + backup ahora | Botón "Exportar todo" y "Crear backup ahora" en Backups; reutiliza `utils.download`. | 0,5 |
| `T-55` | UX-12 Import multi-semana | Aceptar `payload_type: "weeks"` o array; preview agrupado. Requiere versión de esquema y validación. | 1,5 |
| `T-56` | UX-13 Historial orden/filtros | Orden por reciente/mejor 1RM/volumen; filtro por equipamiento. | 1,0 |
| `T-57` | UX-14 Agenda | Mostrar `scheduled_date` en Planes/Semana y resaltar hoy. | 0,5 |
| `T-58` | UX-15 Rutas web | `history.pushState` por vista + `popstate`; en Android sigue mandando el back nativo. | 1,5 |
| `T-59` | UX-22 Análisis legible | Etiquetas de ejes, tooltips táctiles, exportar informe, comparar temporadas. | 1,5 |
| `T-60` | UX-23 PWA | `manifest.webmanifest` + service worker cache-first; no aplica al APK. | 1,0 |
| `T-61` | UX-24 i18n | **Decisión pendiente:** si no hay demanda, cerrar como "no se hace". | 2,0 |
| `T-62` | UX-25 IA "Comprobando…" | Ya cubierto en T-17. | — |
| `T-63` | UX-26 Progreso de descarga IA | Deshabilitar botón + estado de progreso; evitar dobles descargas. | 0,5 |
| `T-64` | UX-27 Guard `aiBusy` | Usar el estado existente o eliminarlo; impedir llamadas concurrentes. Tests de IA. | 0,25 |
| `T-65` | UX-28 Cachear canonicalización | `Map` en memoria + prompt de catálogo reducido; timeout configurable. Tests de IA. | 0,5 |
| `T-66` | Reserva | Hueco para feedback de usuarios tras v1.1.1. | — |

### 5.2 Deuda técnica (T-70…T-75)

| Tarea | Qué | Criterio | Est. |
|---|---|---|---:|
| `T-70` | P4-4 Partir `ui.js` | Extraer vistas a `ui/home.js`, `ui/planes.js`, `ui/session.js`, `ui/exercise.js`, `ui/analytics.js`, `ui/history.js`, `ui/modals.js`; sin cambiar comportamiento. Tests de render por vista. | 3,0 |
| `T-71` | P4-4 Partir `actions.js` | Separar acciones de import/backup, IA, temporadas y navegación. | 1,5 |
| `T-72` | P4-5 `CHANGELOG` + `engines` | Ya iniciado en T-08; añadir `"engines": { "node": ">=22" }`. | 0,1 |
| `T-73` | P4-1/2/3 Limpieza repo | Borrar `Google_play.txt`, comprimir/mover `icon.png`, archivar `LLM/session-strenght.md`. | 0,25 |
| `T-74` | E2E Android | Instrumentación o Maestro para flujo crítico: crear semana → sesión → serie → finalizar. | 2,0 |
| `T-75` | Cobertura | Reporte de cobertura con `c8`/`node --experimental-test-coverage`; umbral inicial 60 % en módulos de lógica. | 1,0 |

### Gate de salida H3

- 30+ suites + E2E Android.
- Cobertura ≥ 60 % en `logic.js`, `analytics.js`, `validate.js`, `merge.js`, `utils.js`.
- Bundle sin empeorar > 10 %.
- Revisión de rendimiento con 30 semanas / 540 ejercicios.

---

## 6. Plan de pruebas

### 6.1 Suites nuevas

| Fichero | Cubre | Tareas |
|---|---|---|
| `tests/test_analytics_periods.mjs` | Periodo efectivo y fallback | T-04 |
| `tests/test_week_numbering.mjs` | Numeración tras borrados | T-10 |
| `tests/test_rest_timer.mjs` | Ciclo de vida, navegación, wake lock | T-07, T-32 |
| `tests/test_session_lock.mjs` | Sesión completada y solo lectura | T-11 |
| `tests/test_session_reopen.mjs` | Reapertura, confirmación y `completed_at` | T-31 |
| `tests/test_set_delete.mjs` | Borrado, reindexado y undo de series | T-30 |
| `tests/test_search_state.mjs` | Reset de página y cursor | T-12 |
| `tests/test_form_validation.mjs` | Números, min/max, errores inline | T-24 |
| `tests/test_version.mjs` | `APP_VERSION` = `package.json` | T-15 |
| `tests/test_settings.mjs` | Preferencias de timer y migración | T-32 |

### 6.2 Suites existentes a ampliar

- `test_data_integrity.mjs`: restore-replace y merge con cuota llena.
- `test_audit_fixes.mjs`: CSV con BOM/fallback, copia de conflicto con UUID.
- `test_ai_fallback.mjs`: estado `unknown`, concurrencia y timeout.
- `test_regression_extra.mjs`: export/import del ID de copia.
- `test_no_inline_handlers.mjs` y `test_no_native_dialogs.mjs`: se mantienen como gate.

### 6.3 Matriz manual

| Escenario | Web Chrome | Web Firefox | Android 13 | Android 16 | Pixel con Nano |
|---|---|---|---|---|---|
| Instalación limpia + Análisis | ✅ | ✅ | ✅ | ✅ | ✅ |
| Importar/exportar semana | ✅ | ✅ | ✅ | ✅ | ✅ |
| Serie con RIR 0–4 y 4+ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Timer: guardar → navegar → volver | ✅ | ✅ | ✅ | ✅ | ✅ |
| Restore con cuota simulada | ✅ | ✅ | — | — | — |
| IA sin soporte / con soporte | — | — | ✅ | ✅ | ✅ |
| TalkBack / teclado | — | — | ✅ | ✅ | — |

### 6.4 Gates automáticos

```bash
npm run verify     # build + lint + todas las suites
npm run perf       # render < 500 ms, save < 50 ms
npm run sync       # assets Android sin www/js ni .map
```

- Prohibido mergear con `verify` rojo.
- Cada fix de bug entra con un test que falla antes y pasa después.
- `npm run perf` se añadirá al CI como parte del gate de H2 para detectar regresiones.

---

## 7. Estrategia de ramas, commits y release

- Ramas por hito: `release/v1.1.0`, `fix/v1.1.1`, `feat/v1.2.0`.
- Commits convencionales: `fix(scope): …`, `feat(scope): …`, `test: …`, `docs: …`.
- Un commit por tarea (código + test). Los cambios de documentación van aparte.
- Tag solo tras el gate del hito; `release.yml` valida que el tag coincide con `package.json`.
- No reescribir historia ya publicada; si hay que corregir, commit nuevo.
- `CHANGELOG.md` se actualiza en T-08 y al cerrar cada hito.

---

## 8. Riesgos y mitigaciones

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Cambiar el periodo por defecto altera tests existentes | Media | Bajo | Actualizar tests de forma intencional; el cambio solo afecta al caso "sin temporada" |
| Timer detenido en un momento que el usuario no espera | Media | Medio | Detener solo en `goHome`/`finishSession`; mantenerlo en sesión↔ejercicio; test explícito |
| Merge con copia superficial deja referencias compartidas | Media | Alto | Test de cuota + revisión de mutaciones; considerar `structuredClone` si el volumen lo permite |
| Cambios de accesibilidad rompen selectores de acciones | Baja | Medio | Mantener `data-action`; los tests de grep y los E2E lo detectan |
| Quitar `capacitor.js` rompe Android | Media | Alto | Probar en dispositivo antes de cerrar T-16; plan B: stub generado en build |
| Pérdida de la clave de firma | Baja | Crítico | Copia en gestor + copia offline + Play App Signing |
| Refactor de `ui.js` introduce regresiones | Alta | Alto | Solo en H3, con tests de render por vista y E2E previo |
| Multi-semana cambia el esquema | Media | Alto | Versionar esquema y mantener compatibilidad con `payload_type: "week"` |
| El trabajo sin commitear se pierde | Media | Crítico | T-03 como primera tarea real; commit antes de cualquier cambio grande |

---

## 9. Cronograma propuesto

| Día | Trabajo | Salida |
|---|---|---|
| 1 | T-01, T-02, T-03 | Repo limpio y firma real |
| 2 | T-04, T-05, T-06 | P1 cerrados + tests |
| 3 | T-07, T-08, gate H1 | `v1.1.0` publicable |
| 4–6 | T-10…T-24 | P2/P3 cerrados |
| 7–10 | T-30…T-41 | UX core + tests |
| 11 | QA manual + gate H2 | `v1.1.1` |
| 12–27 | T-50…T-66 | Producto H3 |
| 28–35 | T-70…T-75 + gate H3 | `v1.2.0` |

> Las fechas son relativas al visto bueno. El calendario real depende de la validación en dispositivo físico y de la cuenta de Play Console.

---

## 10. Registro de decisiones y constancia

| ID | Fecha | Decisión | Estado |
|---|---|---|---|
| D-01 | 2026-10-22 | Se crea este plan a partir de `AUDITORIA-2026-10.md`; **no se inicia implementación**. | Aceptada |
| D-02 | 2026-10-22 | H1 se limita a P0 + P1 + P2-2 + commit + CHANGELOG. | Aceptada |
| D-03 | 2026-10-22 | El refactor de `ui.js`/`actions.js` se difiere a H3. | Aceptada |
| D-04 | 2026-10-22 | Cada bug se corrige con test previo que reproduce el fallo. | Aceptada |
| D-05 | 2026-10-22 | Un commit por tarea; documentación en commits separados. | Aceptada |
| D-06 | 2026-10-22 | El material de firma nunca entra al repositorio. | Aceptada |
| D-07 | 2026-10-22 | La auditoría es la fuente de verdad; al cerrar una tarea se actualizan ambos documentos. | Aceptada |
| D-08 | Pendiente | ¿Se implementa i18n (UX-24) o se descarta? | Abierta |
| D-09 | Pendiente | ¿El reporte de sesión se queda como descarga o pasa a vista in-app (T-51)? | Recomendada vista in-app |
| D-10 | Pendiente | ¿Se publica PWA (UX-23) en H3 o se mantiene solo APK + web estática? | Abierta |
| D-11 | 2026-10-22 | H1 ejecutado en 5 commits de código/tests + 4 de documentación; T-03 se agrupó en 3 commits coherentes (feature, docs, auditoría) en lugar de 8. | Aceptada |
| D-12 | 2026-10-22 | Los bugs H2 se agruparon en dos commits (`3e65de4` P2 y `72b461a` P3) porque comparten `logic.js`/`ui.js`/`actions.js` y el bundle; se añadieron 9 suites (28 en total). | Aceptada |
| D-13 | 2026-10-23 | T-30/T-31 se agruparon en `63a3244` porque comparten `ui.js`/`actions.js`/`logic.js`; se añadieron 2 suites (30 en total). | Aceptada |
| D-14 | 2026-10-23 | T-33/T-35/T-38 se agruparon en `7f9e5cc` porque comparten `ui.js`; la cobertura se amplió en `test_ui_p3.mjs` sin sumar suites. | Aceptada |

**Constancia:** documento creado el 2026-10-22. H1, los bugs H2 P2/P3 y T-30/T-31/T-33/T-35/T-38 están implementados; F0–F7 del plan completo están implementadas y verificadas, y F8 queda documentado con la excepción de bundle y la QA Android explícitamente pendientes. T-02 sigue bloqueado por las credenciales del propietario y no se han inventado credenciales.

---

## 11. Tablero de seguimiento

### H1

- [x] `T-01` Ignorar keystore de prueba
- [ ] `T-02` Firma real + secrets (pendiente de credenciales)
- [x] `T-03` Commitear trabajo pendiente
- [x] `T-04` Periodo efectivo de analítica
- [x] `T-05` Guardado en restore "replace"
- [x] `T-06` Guardado en cierre de conflictos
- [x] `T-07` Ciclo de vida del timer
- [x] `T-08` CHANGELOG + cierre documental
- [ ] Gate H1 + tag `v1.1.0` (bloqueado por T-02)

### H2

- [x] `T-10` Numeración de semanas
- [x] `T-11` Bloqueo de sesión
- [x] `T-12` Búsqueda/paginación
- [x] `T-13` Reelegir archivo
- [x] `T-14` RIR 4 histórico
- [x] `T-15` Versión única
- [x] `T-16` `capacitor.js` web (QA Android pendiente)
- [x] `T-17` Estado "Comprobando IA"
- [x] `T-18` CSV BOM + fallback
- [x] `T-19` ID de copia de conflicto
- [x] `T-20` Promesa de confirm
- [x] `T-21` Aria-labels base (QA TalkBack pendiente)
- [x] `T-22` Tema sin FOUC (QA visual pendiente)
- [x] `T-23` Preview enriquecido
- [x] `T-24` Validación numérica de formularios
- [x] `T-30` Borrar serie + undo
- [x] `T-31` Reabrir sesión
- [ ] `T-32` Timer configurable
- [x] `T-33` Contexto en modal de serie
- [ ] `T-34` Siguiente serie
- [x] `T-35` Cronómetro de sesión
- [ ] `T-36` Indicador de guardado
- [ ] `T-37` Aviso de cambios sin guardar
- [x] `T-38` Cerrar tocando fuera
- [ ] `T-39` Preview enriquecido (fusionado)
- [ ] `T-40` Accesibilidad completa
- [ ] `T-41` Tema automático
- [ ] Gate H2 + tag `v1.1.1`

### H3

- [ ] `T-50`…`T-66` Producto
- [ ] `T-70`…`T-75` Deuda técnica y E2E
- [ ] Gate H3 + tag `v1.2.0`

### Plan completo F0–F8

- [x] `F0` Baseline y red de seguridad
- [x] `F1` Importación robusta (`47af47a`)
- [x] `F2` Variantes, catálogos y schema v4 (`f073d94`)
- [x] `F3` Alta manual y corrección de Ad-hoc (`2ad957c`)
- [x] `F4` Estadísticas correctas (`6845112`)
- [x] `F5` Día/sesión export/import (`481b628`)
- [x] `F6` Auto-agenda y fechas editables (`3b541a8`)
- [x] `F7` Calendario (`44745f1`)
- [x] `F8` Verify/perf/docs/migración v4/release notes
- [ ] `F8` QA manual Android (requiere dispositivo)
- [ ] `F8` Aceptar excepción de bundle o abrir fase de reducción

### Decisiones del cierre F8

| ID | Decisión |
|---|---|
| **D-15** | El presupuesto original de bundle (62 000 B gzip) no se cumple. Se documenta la desviación y se deja la aceptación expresa o una fase de reducción como decisión pendiente; no se recortan capacidades ni se añaden dependencias para maquillar la métrica. |
| **D-16** | La migración v4 se prueba con fixture v3 y backups v3/v4 sintéticos; no se versiona un backup real del propietario. La validación con datos reales se hace en QA Android. |
| **D-17** | El calendario es de solo lectura y se alimenta de `scheduled_date` + estado/`completed_at`; no escribe en la BD. |
| **D-18** | La importación de día usa `payload_type: "session"`, destino elegido en preview y copia por defecto ante colisión. La semana de origen no se modifica salvo elección explícita. |

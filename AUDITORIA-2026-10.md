# Auditoría técnica y de usabilidad — Strength Tracker

**Fecha:** 2026-10-22 (actualizada 2026-10-23) · **Rama:** `master` · **HEAD inicial:** `95761f5` (`fix: verify pipeline and document debug APK`, 2026-09-19) · **HEAD de código:** `44745f1` (F7) + cierre documental F8
**Árbol de trabajo:** limpio tras el commit de cierre F8
**Alcance:** código de `www/js/`, tests, scripts, build Android, documentación y estado de release.
**Método:** lectura de código, `npm run verify`, `npm run perf`, `git status/log`, revisión de specs y docs.

> Este documento es interno y no se publica en GitHub Pages (Jekyll solo construye `docs/`).
> La ejecución está planificada en [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md).
> **Estado 2026-10-23:** H1, bugs P2/P3 de H2 y UX core T-30/T-31/T-33/T-35/T-38 ejecutados; **F0–F7 del plan completo implementadas** y F8 documentado. Quedan T-02 (firma real), la QA Android, T-32/T-34/T-36/T-37/T-41 y la aceptación de la excepción de bundle.

---

## 1. Resumen ejecutivo

La aplicación está **funcionalmente completa y el quality gate de código pasa**, pero **no está lista para publicar tal cual**. Los bloqueos son de proceso/firma, QA en dispositivo y presupuesto de bundle:

| Área | Estado |
|---|---|
| Build + lint + tests | ✅ `npm run verify` → exit 0 (**40 suites**) |
| Rendimiento | ✅ dentro de umbrales (ver §2) |
| Funcionalidad core | ✅ semanas, sesiones, series, RIR, 1RM, analítica, temporadas, backups, IA opcional, catálogos v4, día, agenda y calendario |
| Código de release | ✅ P1, P2 y P3 de código cerrados; F0–F7 implementadas; queda QA manual de T-16/T-21/T-22 y Android |
| Firma de producción | ⚠️ upload key local nueva y AAB firmado; faltan secrets de CI y subir a Play |
| Bundle | ⚠️ 276 464 B min / 70 143 B gzip -9; excepción documentada, no cumple 62 000 B |
| Repositorio | ✅ limpio tras el cierre F8; material de firma ignorado y trabajo versionado |
| Play Console | ⏳ solo quedan tareas manuales del propietario |

**Conteo de hallazgos:**

| Severidad | Nº | Significado |
|---|---:|---|
| **P0** | 2 | Bloquea publicar / riesgo de seguridad |
| **P1** | 3 | Pérdida de datos o funcionalidad visible rota |
| **P2** | 5 | Comportamiento incorrecto visible, con workaround |
| **P3** | 12 | Menor / accesibilidad / consistencia |
| **P4** | 6 | Cosmético o deuda técnica |
| **UX** | 28 | Mejoras de usabilidad propuestas (no bugs) |

### Estado de resolución tras H1 y H2 P2/P3 (2026-10-22)

| Hallazgo | Tarea | Estado |
|---|---|---|
| P0-1 keystore de prueba sin ignorar | T-01 | ✅ Corregido y verificado con `git check-ignore` |
| P0-2 firma de producción | T-02 | ⏳ Pendiente de clave y secrets del propietario |
| P1-1 Análisis vacío sin temporada | T-04 | ✅ Corregido + `test_analytics_periods.mjs` |
| P1-2 restore-replace falso éxito | T-05 | ✅ Corregido + test P1-2 |
| P1-3 merge falso éxito | T-06 | ✅ Corregido + test P1-3 + reintento |
| P2-1 numeración de semanas | T-10 | ✅ `logic.nextWeekNumber` + `test_week_numbering.mjs` |
| P2-2 timer fuera de vista | T-07 | ✅ Corregido + `test_rest_timer.mjs` |
| P2-3 sesión completada editable | T-11 | ✅ Guard en lógica + solo lectura + `test_session_lock.mjs` |
| P2-4 búsqueda/paginación/cursor | T-12 | ✅ `test_search_state.mjs` |
| P2-5 reelegir mismo archivo | T-13 | ✅ `test_file_input.mjs` |
| P3-1…P3-4 y P3-6…P3-12 | T-14…T-24 | ✅ Código + tests; T-16/T-21/T-22 pendientes de QA manual. P3-5 (reporte in-app) queda en H3/T-51. |
| UX-1 borrar serie + deshacer | T-30 | ✅ `test_set_delete.mjs` + botón y toast con acción |
| UX-2 reabrir sesión | T-31 | ✅ `test_session_reopen.mjs` + confirmación |
| UX-4 contexto en modal de serie | T-33 | ✅ Plan, serie anterior y 1RM + test de render |
| UX-6 cronómetro de sesión | T-35 | ✅ `started_at` visible y actualizado cada 30 s |
| UX-18 cerrar tocando fuera | T-38 | ✅ Confirm/form/preview con guard de fondo |
| UX-3, UX-5 y UX-16…UX-21 restantes | T-32/T-34/T-36/T-37/T-41 | ⏳ Planificado |
| Resto UX | H3 | ⏳ Planificado |

### Plan completo F0–F8 (2026-10-23)

| Fase | Commit | Estado | Evidencia |
|---|---|---|---|
| F0 Baseline | `7b2f8c0` | ✅ | 30 suites, perf y bundle |
| F1 Importación | `47af47a` | ✅ | Parser tolerante, archivos/portapapeles |
| F2 Variantes/catálogos | `f073d94` | ✅ | Schema v4, copia pre-v4, remapeo |
| F3 Alta manual | `2ad957c` | ✅ | Catálogo, IDs custom, Ad-hoc |
| F4 Estadísticas | `6845112` | ✅ | Adherencia, intensidad, e1RM, `set_index` |
| F5 Día/sesión | `481b628` | ✅ | Export/import, preview, origen intacto |
| F6 Agenda | `3b541a8` | ✅ | Auto-agenda no destructiva, fechas editables |
| F7 Calendario | `44745f1` | ✅ | Planificado/completado/fuera/vencido |
| F8 Cierre | docs | ✅/⏳ | Verify/perf/docs; QA Android y bundle pendientes |

---

## 2. Estado verificado (2026-10-23)

```text
npm run verify   → exit 0   (build:check + eslint + 40 suites)
npm run perf     → dentro de umbrales
```

| Operación | avg | p95 | max | Umbral |
|---|---:|---:|---:|---:|
| `render` | 0,37 ms | 0,79 ms | 5,99 ms | < 500 ms |
| `save` | 1,19 ms | 1,62 ms | 1,82 ms | < 50 ms |
| `analytics.observations` | 0,26 ms | 0,0 ms | 26,04 ms | < 200 ms |

- Benchmark: 30 semanas × 3 sesiones × 6 ejercicios × 4 series (540 ejercicios), 100 iteraciones.
- Bundle: `www/dist/app.js` = **276 464 B minificados / 70 143 B gzip -9** (70 506 B gzip 6). **No cumple** el presupuesto de 62 000 B; ver excepción en `PLAN-COMPLETO-2026-10.md` §11.1.
- Fuente: **20 módulos ES, 8 895 líneas** en `www/js/`. `ui.js` y `actions.js` concentran la complejidad.
- Tests: **40 suites, 5 430 líneas**, Node ESM con `node:assert/strict` (sin Jest/Vitest). F1–F7 añadieron parser tolerante, variantes/catálogos, alta manual, analítica correcta, día, agenda y calendario.
- Build Android **no se re-ejecutó** en esta máquina (WSL2 ARM64 + `aapt2` sin binario linux-aarch64; ver `EXPLICACION.md`). Último APK/AAB verificado: 2 611 670 B / 2,58 MB (26-sep-2026).
- CI: `.github/workflows/ci.yml` (build, lint, tests, sync Android), `release.yml` (AAB firmado), `pages.yml` (Jekyll).

---

## 3. Bugs encontrados

### P0 — Bloqueantes de publicación

#### P0-1 · Keystore de prueba sin ignorar en git

- **Ficheros:** `android/keystore/strengthapp-test.jks`, `android/keystore.properties.test` (sin rastrear).
- **Causa:** `.gitignore` solo cubre `keystore/strengthapp-release.jks` y `keystore.properties` en la raíz; no cubre `android/keystore/`.
- **Riesgo:** un `git add -A` sube material de firma y credenciales de prueba al repositorio. Aunque sea una clave de test, sienta precedente y puede filtrar contraseñas.
- **Fix:** añadir a `.gitignore`:
  ```gitignore
  android/keystore/
  android/keystore.properties*
  !android/keystore.properties.example
  ```
  y rotar cualquier credencial que haya estado expuesta.

#### P0-2 · Firma de producción pendiente

- El keystore antiguo de ejemplo usaba `Caf12345!`. La nueva upload key está en `~/.config/strengthapp/` y el AAB de 1.1.0 ya está firmado; queda configurar los secrets y subirlo.
- Faltan `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` y `KEY_PASSWORD` reales en GitHub Secrets.
- Además, `LLM/session-strenght.md` (versionado, 332 KB) contiene esa contraseña en claro. Rotar la clave invalida el secreto, pero conviene retirar la transcripción del repo y revisar el historial (T-73).
- **Fix:** generar upload key propia, guardarla fuera del repo y configurar los secrets antes de subir el AAB. Perder la clave impide actualizar la app (salvo Play App Signing).

---

### P1 — Alto (datos o funcionalidad visible rota)

#### P1-1 · El Análisis aparece vacío si no hay temporada activa

- **Dónde:** `www/js/data.js:25` (`analyticsPeriod: 'active_season'`) + `www/js/analytics.js:166-174`.
- **Qué pasa:** `periodBounds('active_season')` devuelve `null` si no hay temporada; `filterPeriod` devuelve `[]` con `bounds === null`. El estado inicial siempre es `active_season`.
- **Reproducción:** instalación nueva (sin temporadas) → registrar y completar una sesión → abrir **Análisis**. Se ven todos los indicadores a cero y "Sin temporada activa", aunque haya datos.
- **Impacto:** la vista estrella de la v1.1.0 parece rota en el primer uso. El usuario puede concluir que no se guardaron sus datos.
- **Fix propuesto:** si no existe temporada activa, usar `last_30_days` (o `all_time`) como periodo por defecto y reflejarlo en el `<select>`. Nunca dejar el periodo apuntando a una temporada inexistente.

#### P1-2 · "Sobrescribir todo" puede mostrar éxito sin restaurar nada

- **Dónde:** `www/js/actions.js:972-988`.
- **Qué pasa:** `utils.save(data, null, true)` puede devolver `false` si la cuota está llena (incluso tras podar backups), pero el resultado se ignora. Después se hace `utils.load()` (que devuelve la BD antigua) y se muestra "✓ Base de datos reemplazada".
- **Comparación:** `backup.restore` sí comprueba el retorno (`www/js/backup.js:95-102`, cubierto por el test H2). El camino de "Sobrescribir Todo" no.
- **Impacto:** falsa sensación de restauración; el usuario cree que recuperó sus datos y sigue con los antiguos (o con menos).
- **Fix:** comprobar el retorno igual que `backup.restore`; si falla, mantener la BD actual, no hacer `setDb`, avisar de cuota llena y dejar el modal abierto.

#### P1-3 · La fusión de backups ignora el fallo de guardado

- **Dónde:** `www/js/actions.js:1044-1049` (`finishConflictResolution`).
- **Qué pasa:** se muta la BD en memoria, se llama `utils.save(currentData, backup.auto, true)` y se ignora el retorno. Si falla la escritura, la sesión ya muestra "✓ Fusión completada" y navega a inicio; al recargar, los cambios no están.
- **Impacto:** pérdida silenciosa del resultado de una resolución de conflictos (el flujo más delicado de la app).
- **Fix:** si `utils.save` devuelve `false`, no dar por completada la fusión: conservar `pendingMergeData`, avisar y permitir reintentar o exportar.

---

### P2 — Medio

#### P2-1 · Números de semana duplicados tras borrar

- **Dónde:** `www/js/logic.js:32` (`createManualWeek`) y `www/js/actions.js:424` (rutina IA): `Object.keys(db.weeks).length + 1`.
- **Reproducción:** crear semanas 1, 2 y 3 → borrar la 2 → crear otra. La nueva vuelve a ser "Semana 3".
- **Impacto:** dos semanas con el mismo número; orden confuso, exportaciones y conversaciones con el entrenador se refieren a la semana equivocada. También afecta a la rutina generada por IA.
- **Fix:** `Math.max(0, ...Object.values(db.weeks).map(w => w.week?.week_number || 0)) + 1`.
- **Estado:** ✅ T-10 (`logic.nextWeekNumber` + `test_week_numbering.mjs`).

#### P2-2 · El temporizador de descanso sigue vivo fuera de la vista de ejercicio

- **Dónde:** `www/js/actions.js:783` y `:819` (`restTimer.start(90)` al guardar cualquier serie); `www/js/ui.js:684` (la barra solo se pinta en la vista de ejercicio).
- **Qué pasa:** el temporizador solo se detiene con "✕" o al iniciar otro. `goHome`, `finishSession` y la navegación a Semana/Sesión no lo cancelan. Si el usuario guarda una serie y vuelve a la sesión, el cronómetro corre invisible y puede vibrar minutos después; el wake lock sigue solicitado.
- **Impacto:** vibraciones inesperadas, consumo de batería y desconcierto ("¿por qué vibra?").
- **Fix:** (a) barra de temporizador persistente en todas las vistas de entrenamiento, o (b) detenerlo al salir de la vista de ejercicio/finalizar sesión. Además, hacer configurable el auto-inicio y la duración.
- **Estado:** ✅ T-07 (barra en Semana/Sesión y parada al salir); la configuración queda en T-32.

#### P2-3 · Una sesión completada permite cambiar el estado de sus ejercicios

- **Dónde:** `www/js/ui.js:679-681` (`toggleComplete` se pinta siempre, sin comprobar `locked`).
- **Qué pasa:** en una sesión finalizada se ocultan editar/borrar/añadir serie, pero el botón "Marcar Fin"/"✔ Hecho" sigue activo y muta `completion.status`.
- **Impacto:** se puede alterar el estado de un entrenamiento cerrado, contradiciendo el bloqueo y ensuciando la analítica de adherencia.
- **Fix:** deshabilitar/ocultar el botón si `locked`, o implementar "Reabrir sesión" explícito (ver UX-2).
- **Estado:** ✅ T-11 (badge de solo lectura + guard en `logic.toggleComplete` + `test_session_lock.mjs`); "Reabrir sesión" queda en T-31.

#### P2-4 · La búsqueda no reinicia la paginación y mueve el cursor al final

- **Dónde:** `www/js/ui.js:389-404` (`setListQuery`) y `www/js/actions.js:527-562`.
- **Qué pasa:** al escribir una búsqueda no se resetea `planesPage`/`historyPage`, así que se muestran hasta 40/60 resultados de golpe y el contador de "Ver más" queda desfasado. Además el `innerHTML` se regenera en cada pulsación y se fuerza `setSelectionRange(value.length, ...)`: editar en medio de la consulta salta el cursor al final.
- **Impacto:** búsqueda incómoda y resultados aparentemente inconsistentes.
- **Fix:** resetear la página a 0 al cambiar la consulta y conservar `selectionStart`/`selectionEnd` en lugar de forzar el final.
- **Estado:** ✅ T-12 (`test_search_state.mjs`).

#### P2-5 · No se puede volver a seleccionar el mismo archivo de importación

- **Dónde:** `www/js/actions.js:863-910` (`handleFileSelect` / `handleBackupFileSelect`).
- **Qué pasa:** no se limpia `input.value`; si el usuario elige el mismo fichero dos veces, el evento `change` no se dispara y parece que "no pasa nada".
- **Fix:** `input.value = ''` al terminar (o antes de abrir el selector).
- **Estado:** ✅ T-13 (`test_file_input.mjs`, incluye error y archivo demasiado grande).

---

### P3 — Bajo

> **Estado:** 11 de los 12 hallazgos P3 están corregidos en código con tests (T-14…T-24). P3-5 (reporte de sesión in-app) se difiere a H3/T-51. T-16 (bridge de Capacitor), T-21 (TalkBack) y T-22 (FOUC) conservan una comprobación manual en dispositivo.

| ID | Dónde | Problema | Impacto / fix |
|---|---|---|---|
| P3-1 | `ui.js:1372-1377` | Un set con RIR 4 histórico no marca ningún botón del selector. | Estado ambiguo. Marcar "4+" como seleccionado solo si `rir_is_open_ended`, o añadir botón "4 (histórico)" activo. |
| P3-2 | `app.js:105` vs `package.json` | El log dice `Strength Tracker v6.7`; la versión real es 1.1.0. | Confunde en soporte/tickets. Leer la versión del bundle o unificar. |
| P3-3 | `index.html:8` | Carga `capacitor.js`, que no existe en `www/`. | 404 en navegador (inocuo en Android). Generar/copiar el shim o quitarlo en web. |
| P3-4 | `ui.js:421-425` | Antes de `ai.init()`, `aiStatus === 'unknown'` se pinta como "IA no disponible". | Parpadeo/etiqueta falsa en cada arranque. Añadir estado "Comprobando IA…". |
| P3-5 | `ui.js:647-650`, `actions.js:1082-1089` | El reporte de una sesión completada solo existe como descarga ("Ver Reporte JSON"): descarga el fichero y te saca a Inicio. "Ver Resultados" en la semana abre la sesión, no el reporte. | No se puede revisar el resultado dentro de la app; mejora: vista de reporte in-app antes de exportar. |
| P3-6 | `utils.js:378-384` | Si falla el share nativo del CSV solo se escribe en consola. | Pérdida silenciosa de la exportación. Usar el mismo fallback al portapapeles que `download()`. |
| P3-7 | `actions.js:1013` | La copia de conflicto usa `session_id: "X (Importada)"` con espacio/paréntesis. | No cumple `ID_PATTERN`, así que al reimportar se sustituye por un UUID aleatorio: la copia no es estable entre exportaciones. Usar `utils.uuid()` y poner "(Importada)" solo en el título. |
| P3-8 | `ui.js:182-201` | Si se abre otro modal mientras hay un `confirm()` pendiente, su promesa nunca se resuelve. | Acción colgada (raro, pero posible con dobles toques). Resolver/rechazar el confirm anterior al abrir otro modal. |
| P3-9 | `ui.js:343-344, 546, 592, 743-745, 865, 919` | Botones solo-icono sin `aria-label` (check de serie, pausa del timer, tema, export JSON) y sin foco inicial/restaurado en modales. | Accesibilidad con teclado/lector de pantalla. Ver UX-20. |
| P3-10 | `index.html:12` | `<body class="dark">` fijo: los usuarios de tema claro ven un flash oscuro antes de `initTheme()`. | FOUC. Aplicar el tema en un script inline mínimo antes del CSS, o quitar la clase y resolver en CSS con `prefers-color-scheme`. |
| P3-11 | `ui.js:1031-1048` | El preview de importación muestra conteos y títulos de sesión, no la lista de ejercicios. | Errores de catálogo/equipo se descubren después de importar. |
| P3-12 | `logic.js:321-322` + `ui.js:42-64` | `submitForm` valida números como texto e ignora `min/max`; una duración vacía cae silenciosamente a 45 min. | Sin error inline. Validar `field.type === 'number'` con `validate.number` y mostrar el rango. |

---

### P4 — Cosmético / deuda

| ID | Problema | Nota |
|---|---|---|
| P4-1 | `Google_play.txt` vacío en la raíz. | Borrar o convertir en nota real. |
| P4-2 | `icon.png` (1,2 MB) duplicado con `play-assets/`. | Comprimir/mover; no entra en el APK, pero engorda el repo. |
| P4-3 | `LLM/session-strenght.md` (332 KB) es una transcripción histórica. | Mover a un archivo/documentación o eliminar del repo. |
| P4-4 | `ui.js` 1 628 líneas y `actions.js` 1 155. | Partir por vistas (`ui/home.js`, `ui/session.js`…) y cargar el catálogo con `import()` diferido. |
| P4-5 | Sin `CHANGELOG.md` ni `engines` en `package.json`. | CI exige Node 22; declararlo evita sorpresas. |
| P4-6 | Sin manifest/service worker → la build web no es instalable como PWA. | Solo si "web app" debe incluir instalación. |

---

## 4. Mejoras de usabilidad

Ordenadas por impacto percibido en el uso diario (no son bugs).

### A. Durante el entrenamiento (mayor impacto)

1. **Eliminar una serie individual y deshacer la última acción.** Hoy solo se puede añadir y duplicar; una serie mal creada no se puede quitar sin editar el plan o borrar el ejercicio. Un "deshacer" de 5 s tras borrar/guardar reduce el miedo a tocar. **Estado:** ✅ T-30 (botón por serie + toast "Deshacer" de 6 s).
2. **Reabrir una sesión completada / desbloquear un ejercicio.** Errata en una nota o una serie olvidada obliga a dejar la sesión mal cerrada. Botón "Reabrir" con confirmación y registro de `modified_at`. **Estado:** ✅ T-31.
3. **Temporizador de descanso configurable.** Auto-inicio on/off, duración recordada (60/90/120/180), sonido además de vibración (la vibración no existe en web/escritorio) y persistencia entre pantallas. Ahora siempre arranca a 90 s y es invisible fuera del ejercicio.
4. **Contexto en el modal de serie:** mostrar el objetivo del plan (`3×8 @ 60 kg`), la serie anterior y el mejor set/1RM del ejercicio. Hoy hay que memorizarlo o cerrar el modal. **Estado:** ✅ T-33.
5. **Botón "Siguiente serie"** dentro del modal para encadenar sin volver a la tabla.
6. **Cronómetro real de sesión.** `started_at` ya se guarda pero no se usa: mostrar tiempo transcurrido frente a la duración estimada. **Estado:** ✅ T-35.
7. **Reordenar ejercicios y mover sesiones entre semanas; duplicar semana/sesión.** Muy útil al repetir rutinas.
8. **Editar metadatos de la semana** (notas, número, fuente) y **borrar una sesión/día** concreta. Hoy no existe `editWeek` ni `deleteSession`.
9. **Precargar la última sesión** al añadir un ejercicio nuevo (reps/kg/RIR del último entreno).
10. **Calculadora de discos y series de aproximación** (warm-up) para gimnasios con barra.

### B. Navegación y gestión de datos

11. **Exportar la base de datos completa** y "crear backup ahora" desde Backups. Hoy solo hay backups automáticos (últimos 5) y export por semana; exportar todo queda escondido en "descargar backup".
12. **Importar varias semanas en un solo archivo.** El esquema solo admite `payload_type: "week"`.
13. **Historial con orden y filtros:** reciente, mejor 1RM, volumen; filtrar por equipamiento; agrupar variantes.
14. **Agenda visible:** mostrar `scheduled_date` en Planes/Semana y resaltar "hoy". Hoy la fecha solo se ve dentro de la sesión.
15. **Rutas/URL en web y botón atrás del navegador.** En escritorio, Atrás sale de la app en vez de navegar.
16. **Indicador "Guardando… / Guardado" y última copia.** El guardado es debounced (400 ms) y el usuario no tiene feedback.
17. **Aviso al cerrar un formulario/modal con cambios sin guardar.**
18. **Cerrar modales tocando fuera** (hoy solo el modal de serie lo permite). **Estado:** ✅ T-38 para confirm, formulario y preview.
19. **Preview de importación con nombres de ejercicios y avisos por ejercicio** (equipo desconocido, cargas 0, IDs normalizados).
20. **Accesibilidad:** `aria-label` en todos los iconos, `aria-pressed` en el check de serie, foco inicial en el diálogo y restauración al cerrar, contraste y tamaños táctiles ≥ 44 px.
21. **Tema automático** (seguir al sistema) y eliminar el FOUC.
22. **Análisis más legible:** etiquetas de fecha/kg en los ejes, valores al tocar un punto, exportar el informe completo y comparar dos temporadas.
23. **PWA instalable** (manifest + service worker) si se quiere mantener la promesa "web app".
24. **Internacionalización ES/EN.** La UI está hardcodeada en español; el `lang="es"` es correcto hoy, pero limita alcance.

### C. IA on-device

25. Estado "Comprobando IA…" en vez de "no disponible" durante `ai.init()`.
26. Progreso y botón deshabilitado durante la descarga del modelo (hoy solo un toast; doble toque = dos descargas).
27. Guard de concurrencia: `state.aiBusy` existe pero **nunca se usa**; dos acciones de IA pueden solaparse.
28. Cachear canonicalizaciones y limitar el prompt del catálogo (hoy envía los ~1 000 IDs en cada llamada de F2; con 6 s de timeout puede fallar en dispositivos lentos).

---

## 5. Cobertura de tests y huecos

Fortalezas: seguridad/XSS, integridad de import/merge, analítica y caché, temporadas, RIR, debounce, IA con mocks y greps anti-dialógos nativos.

Huecos detectados (sin test):

- ~~`finishConflictResolution` y restore "replace" ante fallo de cuota~~ → cubiertos en H1/H2 (`test_data_integrity.mjs` 14/14).
- ~~`restTimer`: parada al navegar y ciclo de vida~~ → cubierto en H1 (`test_rest_timer.mjs`).
- ~~Numeración de semanas tras borrar (P2-1)~~ → `test_week_numbering.mjs`.
- ~~`toggleComplete` en sesión bloqueada (P2-3)~~ → `test_session_lock.mjs`.
- ~~Reset de paginación/búsqueda (P2-4)~~ → `test_search_state.mjs`.
- ~~BOM de CSV y escapes en Excel~~ → `test_regression_extra.mjs`.
- ~~Importación tolerante y archivos/portapapeles seguros~~ → `test_import_payload`, `test_file_input`, `test_clipboard_import`, `test_preview_import`.
- ~~Variantes, catálogos y migración v4~~ → `test_variant_identity`, `test_schema_v4`, `test_exercise_catalog`.
- ~~Adherencia, intensidad histórica, `set_index` y e1RM bruto~~ → `test_analytics_correctness`, `test_ui_p3`.
- ~~Export/import de día y colisión~~ → `test_session_export`.
- ~~Auto-agenda y fechas editables~~ → `test_scheduling`.
- ~~Calendario~~ → `test_calendar_model`.
- Renderizado de vistas (no hay DOM/jsdom; los tests mockean `document`).
- E2E Android/instrumentación real (solo boilerplate de Capacitor).
- Muestra de calendario a 320 px, TalkBack y migración con backup real.

Además, `npm test` encadena con `&&`: el primer fallo detiene el resto y no hay reporte agregado ni cobertura.

---

## 6. Documentación desactualizada (corregida)

| Documento | Decía | Ahora |
|---|---|---|
| `README.md` | "las seis suites automatizadas", `index.html` como app autocontenida | 40 suites, shell + 20 módulos + bundle |
| `docs/RELEASE.md` | "12 suites de tests" | 40 suites; bundle actual y excepción |
| `docs/PERF.md` | "15 suites de tests", referencia de sept. | 40 suites + medición de oct. 2026 |
| `status.md` | "16 suites", estado de sep. | 40 suites, estado 2026-10-23, F0–F7 + F8 documentado, bundle con excepción |
| `EXPLICACION.md` | app en 1 archivo, `minSdk 24`, `dist/`, `keystore/` en raíz, backups de 7 días | shell + 20 módulos, `minSdk 28`, rutas reales en `android/`, backups últimos 5 |
| `SPEC.md` | "pendiente de pruebas manuales", `test_security_merge.js` | implementada/verificada, suite eliminada y portada a `test_regression_extra.mjs` |
| `PLAN_MEJORAS.md` | fases 0–4, sin backlog | fases 0–4 + F0–F8 + Fase 5 con el backlog priorizado |
| `docs/MIGRACION-v4.md` | no existía | notas de migración, compatibilidad y rollback |

Riesgos de documentación que **siguen abiertos**:

- `docs/IA-ONDEVICE.md` mantiene sin marcar la validación física de F1–F3 en Pixel (no se puede verificar aquí).
- El prompt LLM está duplicado en `README.md`, `docs/prompt-ia.md` y `www/js/config.js`; cualquier cambio debe sincronizar los tres.
- `EXPLICACION.md` conserva la transcripción histórica de cómo se creó el proyecto (v6.6 → v1.1.0); es útil como registro, no como guía de arquitectura actual.
- `CHANGELOG.md` ya existe desde H1; falta mantenerlo al cerrar H2/H3.

---

## 7. Backlog priorizado

> Secuencia detallada, dependencias, tests y criterios de aceptación:
> [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md).

### Antes de publicar (H1)

1. ✅ `P0-1` ignorar material de firma de prueba y source maps (T-01).
2. ⏳ `P0-2` generar upload key real + secrets (T-02, requiere credenciales).
3. ✅ `P1-1` periodo de analítica con fallback (T-04).
4. ✅ `P1-2` y `P1-3` comprobar `utils.save` en restore-replace y merge (T-05/T-06).
5. ✅ `P2-2` detener el temporizador al salir y mostrarlo en Semana/Sesión (T-07).
6. ✅ Corregir conteos y arquitectura en README/RELEASE/PERF/EXPLICACION/SPEC.
7. ✅ Commitear el trabajo pendiente (3 commits de recuperación + 5 de H1).

### Primera actualización post-lanzamiento (H2)

8. ✅ `P2-1` numeración de semanas (T-10).
9. ✅ `P2-3`, `P2-4`, `P2-5` (T-11…T-13).
10. ✅ UX-1, UX-2 y UX-4 (T-30, T-31, T-33); ⏳ UX-3 timer configurable (T-32).
11. ✅ Tests de los huecos de §5 (40 suites).
12. ✅ Plan completo F0–F7; ⏳ QA Android y decisión de bundle.

### Medio plazo (H3)

12. UX-7/8 (reordenar, duplicar, editar/borrar sesión y semana), UX-11/12 (export completo, multi-semana).
13. UX-20 accesibilidad, UX-21 tema, UX-15 rutas web.
14. Partir `ui.js`/`actions.js` (P4-4) y añadir E2E.
15. Backlog diferido ya conocido: B.8 (merge a nivel de serie), E.2 (`comparableRir`), validación física de F1–F3 en Pixel.

---

## 8. Cómo reproducir esta auditoría

```bash
cd /home/jorecvil/Proyectos/StrengthApp-Store
npm run verify          # build + eslint + 40 suites
npm run perf            # benchmark
git status --short      # debe estar limpio
git log --oneline -8
```

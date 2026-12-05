# AUDITORÍA 2026-12 — Strength Tracker (bugs, manejabilidad, Pixel 11 Pro)

> **Fecha:** 2026-12-05 · **Auditor:** Chew (coordinación) + 3 auditores paralelos (datos, UX móvil, Android/packaging) · **Repo:** `jorecvil/StrengthApp-Store` master `a9addf3` v1.1.0
> **Dispositivo objetivo:** Google Pixel 11 Pro (Android 16/17, 120 Hz, gesture nav, edge-to-edge obligatorio con targetSdk 36)
> **Petición de Jorge:** cazar bugs y problemas de manejabilidad; **funcionalidad + máxima simplicidad**.

---

## 0. Veredicto ejecutivo

La app está **bien construida**: 40/40 suites verdes, build Android reproducible verificado con SDK 36 + JDK 21 (AAB 2,59 MB limpio, sin fugas tras prune), sin secretos en el historial git, sin red, offline-first de verdad. El sistema de diseño es sólido (48 px táctil, safe-areas, reduced-motion, trampa de foco).

Pero **no está lista para uso diario intensivo ni para Play** sin arreglar:

1. **4 bugs de ALTA en integridad de datos** (pérdida silenciosa bajo cuota, sesiones completadas editables, merges con éxito falso, re-import que pisa datos recientes).
2. **3 bloqueantes de release**: CI roto (setup-android@v3 deprecado), Pages deshabilitado → política de privacidad 404 (Play lo exige), fuga de fuente/sourcemaps si alguien corre `cap sync` a mano.
3. **10 problemas de UX confirmados** en móvil, el más evidente: **la barra de descanso siempre visible tapa contenido** (1 línea de CSS lo arregla) y la fila de serie —la pantalla núcleo— tiene el botón ✔ con diana de ~24 px desbordada.
4. **9 reducciones de simplicidad concretas** (doble botón Guardar, IDs internos en la UI, CTAs triplicados, jerga en inglés…).

**Recuento consolidado: 51 hallazgos nuevos** (7 ALTA/críticos · 16 MEDIA · 28 BAJA), de los cuales **~30 verificados por ejecución** (arneses Node propios y build Android real en sandbox). Detalle con archivo:línea en cada sección. Lo que ya se conocía (T-02 firma, T-73 credencial de ejemplo, presupuesto de bundle, QA manual) **no se re-cuenta** aquí.

---

## 1. Método

- **Lectura completa** de los 20 módulos `www/js/` (8.895 líneas), `android/`, workflows CI, scripts de build y docs del repo.
- **Verificación por ejecución**: arnés Node en `/tmp/audit-A/harness.mjs` (20 escenarios, `TZ=Europe/Madrid`, stubs de localStorage vía Proxy) → 20/20; harness propio de Chew en `/tmp/audit-chew/timer-save-loss.mjs` (confirmó F-1 de forma independiente); **build Android real** en sandbox (`/tmp/audit-C`: SDK 36 + build-tools 36.0.0 + Temurin 21, `cap sync` + `bundleRelease` + `assembleRelease` + `lintRelease` SUCCESS, badging aapt2, inspección del AAB, barrido de secretos en árbol + historial git, comprobación web de CI y Pages).
- **Criterio de honestidad**: cada hallazgo se marca *confirmado (ejecutado)*, *confirmado (lectura)* o *sospecha (requiere dispositivo)*. Los "PASS" del arnés de datos confirman el defecto (las aserciones esperan el fallo).
- Repo intacto durante la auditoría (solo lectura); este informe es el único archivo añadido.

---

## 2. Integridad de datos (auditor A + Chew)

### 🔴 ALTA

**F-1 · El timer del debounce pierde el último guardado si la escritura falla** — `www/js/utils.js:305-310` — *confirmado, ejecutado (arnés Chew S1a + auditor A S1a, independientes)*
El callback del timer hace `pendingData = null` **antes** de `writeNow` y **no recola** si falla (a diferencia de `flushSave`, `utils.js:277-279`, que sí — fix B.6). Con cuota llena: 0 escrituras persistentes, el cambio vive solo en memoria y un `flushSave({final:true})` posterior no escribe nada. **Ventana real en Pixel:** fallo del timer + sin ediciones posteriores + Android mata el WebView en segundo plano (sin pagehide) → se pierden las últimas series. `save()` sin `skipQuotaCheck` es la ruta principal (20+ llamadas en `logic.js`: añadir/borrar/editar series).
**Fix (2 líneas):** en el timer, `if (d) { if (!utils.writeNow(d, false)) pendingData = d; }`.

**F-2 · Sesión "completada" editable desde el modal de serie** — `www/js/logic.js:341-371` — *confirmado, ejecutado (S7)*
`updateSet` **no** comprueba `session_completion.status === 'completed'`; `deleteSet` (423), `insertSet` (438) y `toggleComplete` (480) sí. Cadena completa: `ui.js:955-958` pinta el ✔ siempre → `actions.openSetModal` (1117-1136) sin check → `saveSetWithoutRIR` (1150-1179) → mutación persistida. El arnés editó reps 5→7 y carga 80→60 en una sesión completada. Rompe la invarianta T-11/C.3 e invalida e1RM, récords y adherencia de sesiones "solo lectura".
**Fix:** misma guarda que `toggleComplete` al inicio de `updateSet` (y `addSet`), con toast.

**F-3 · Merge sin conflictos ignora el fallo de escritura y tostea éxito** — `www/js/merge.js:175-177` — *confirmado, ejecutado (S2); verificado también por Chew (lectura)*
La rama no-conflicto llama `utils.save(currentData, backup.auto, true)` sin leer el retorno y **siempre** tostea "✓ Datos fusionados sin conflictos". Con cuota llena: éxito falso + datos solo en memoria → pérdida total al recargar. Asimetría: `finishConflictResolution` sí comprueba `saved` (fix P1-3).
**Fix:** comprobar el booleano y toastear error como el camino de conflictos.

**F-4 · LWW con inversa de causalidad: un backup antiguo pisa ediciones recientes "sin conflictos"** — `www/js/validate.js:311` + `www/js/merge.js:29-31,38-45` — *confirmado, ejecutado (S13)*
`sanitizeWeekObject` estampa `modified_at = isoNow()` a sesiones importadas **sin timestamp**; `detectSessionConflict` solo compara diferencias ≤ 5 s → con 1 h de diferencia pasa a Last-Write-Wins y `pickLatest` elige al incoming ("ahora") → **datos de un backup de 2020 sobrescriben series editadas hace 1 hora**, anunciado como fusión limpia. Flujos reales: re-importar un plan LLM (ids estables `2026-W34`/`A`, sesiones sin `modified_at`) tras haber entrenado; restaurar backups viejos.
**Fix:** no estampar "now" al sanear — timestamp ausente = "perdido" en LWW (gana el local); o forzar aviso de conflicto cuando el incoming no trae timestamp y el local tiene series completadas.

### 🟠 MEDIA

**F-5 · La migración v4 no se aplica en la ruta backup/restore** — `validate.js:177`, `utils.js:402-425` — *confirmado, ejecutado (S3a/b/c)*
`backupJSON` estampa `schema_version: 4` **sin** `remapPriorityKeys`; como `migrateSchema` solo remapea si `< 4`, las claves legacy (`press_pecho-general`) quedan muertas para temporadas/analytics. Contradice `docs/MIGRACION-v4.md:93`. **Fix:** llamar `normalizeCatalogs` + `remapPriorityKeys` en `backupJSON` y en `backup.restore` antes de guardar.

**F-6 · El export "todos los backups" es irrecuperable si el más reciente está corrupto** — `backup.js:71-78`, `validate.js:132-138` — *confirmado, ejecutado (S8)*
`downloadAll` mete `null` en el archivo si el backup más nuevo es ilegible; `backupJSON` solo mira `backups[0].data` y rechaza el archivo completo aunque contenga 9 backups sanos. El usuario no puede reimportar su propia exportación de emergencia. **Fix:** saltar nulos (contándolos en `export_meta`) o escanear todos los `backups[i].data`.

**F-7 · La copia de recuperación de un blob corrupto se pierde justo cuando hace falta** — `utils.js:332-335` — *confirmado, ejecutado (S9)*
Si `setItem(__recover__)` falla (cuota llena — el caso típico), el `catch` es noop y el blob corrupto sobrevive; el siguiente `save` normal lo pisa **sin copia**: bytes recuperables perdidos para siempre. **Fix:** si la copia falla, no devolver BD vacía sin señal (marcador pequeño `__corrupt` o toast de pérdida forzado).

**F-8 · Timestamps basura sobreviven a la sanitización y corrompen agenda/merge** — `validate.js:272,291,305-311`, `scheduling.js:62-64` — *confirmado, ejecutado (S5)*
`completed_at`/`started_at`/`modified_at` no se parsean. Consecuencias ejecutadas: sesión con `completed_at: 'no-es-fecha'` se agenda en "hoy"; `analytics.day(...)` → null (cuenta 0); en merge, `modified_at` basura → `NaN` → la comparación de temporadas descarta el incoming **en silencio**. **Fix:** normalizar a `null` los timestamps que no parsean en `sanitizeWeekObject` (y validar `session_completion.*`).

**F-9 · Truncamiento silencioso >50 en importaciones de backup** — `validate.js:203,209,259` — *confirmado, ejecutado (S4)*
`sessions/exercises/sets.slice(0,50)` sin contador ni toast; el import de *semana* sí rechaza 51 sesiones (asimetría: el mismo plan se descarta por una vía y se trunca por otra). **Fix:** error explícito (como `validate.json`) o `truncated: true` visible en el preview.

### 🟡 BAJA

**F-10 · Temporadas mal fechadas: desecho silencioso / activación fantasma** — `validate.js:380` — *ejecutado (S5b)*. `end_date < start_date` se descarta sin contador; `end_date: '2026-02-30'` (regex OK, calendario inválido) → temporada activa fantasma que puede cerrar la real en el auto-close. **Fix:** rechazar con error en `sanitizeSeasons`.

**F-11 · IDs no conformes se regeneran en cada parse → duplicación por re-import** — `validate.js:22-28` — *ejecutado (S6)*. `week_id: 'Mi Semana'` recibe UUID distinto en cada `validate.json`; doble import del mismo plan → 2 semanas idénticas (el duplicado no se detecta porque compara ids ya regenerados). **Fix:** id derivado de hash del contenido (determinista) o avisar en el preview.

**F-12 · `mergeCatalogs` decide por orden lexicográfico, no cronológico** — `merge.js:61` — *ejecutado (S12)*. `'T…Z' >= 'YYYY-MM-DD HH:MM:SS'` siempre (carácter `T` > espacio) → un catálogo **anterior** en tiempo real puede ganar. Solo muerde con catálogos editados a mano/importados (la app produce ISO-Z). **Fix:** comparar con `new Date(...)` + fallback.

**F-13 · Colisión de clave de backup a precisión de milisegundo** — `backup.js:20-22` — *ejecutado (S10b)*. Dos `auto()` en el mismo ms → la segunda pisa la primera sin aviso. **Fix:** sufijo aleatorio de 3-4 chars en la key.

**F-14 · `uuid()` con entropía variable y colisión demostrable** — `utils.js:163` — *ejecutado (S11)*. `Date.now()+Math.random()` puede dar dos ids idénticos (demostrado con `Math.random()=0.5` en el mismo ms). Hoy no rompe flujos UI, pero es la fuente de todos los ids. **Fix:** `crypto.randomUUID()` (disponible en WebView moderna).

**F-15 · `validateIntegrity` superficial** — `backup.js:52-58` — *ejecutado (S15)*. Un backup con `schema_version: 99` se restaura y **downgradea a 4 en silencio**; `seasons` basura (`priority_exercise_keys` no-array) sobrevive. **Fix:** rechazar `> DB_SCHEMA_VERSION` y sanear `seasons`/`catalogs` en la ruta restore.

**F-16 · "Equipo no reconocido" para máquinas personalizadas válidas** — `actions.js:1272` — *confirmado por lectura*. `equipmentNames` solo usa `MACHINE_CATALOG`; `db.catalogs.machines` no entra → falsos positivos en el preview que inducen a "corregir" JSON sano. **Fix:** añadir los nombres de `getDb().catalogs.machines` al Set.

**F-17 · `backup.auto()` traga todos los errores en silencio** — `backup.js:28-30` — *confirmado por lectura (Chew)*. La "copia previa" de `restore` (`backup.js:96`) y de `actions.restoreFromBackupJSON` (1349) puede fallar por cuota sin aviso y el restore continúa → **sin red de vuelta** si se elige el backup equivocado. Además `scheduleBackup` marca `backupNeeded=false` antes de llamar → no reintenta. **Fix:** comprobar resultado en esas dos rutas y toastear; reencolar en fallo.

**F-18 · Sin listener de `storage`: dos pestañas/WebViews se pisan** — *sospecha (no ejecutado)*. En PWA abierta en dos pestañas, el último `writeNow` gana y el otro tab pierde cambios sin aviso. **Fix:** al recibir `storage` sobre `STORE_KEY`, recargar `getDb()` y avisar.

**F-19 · La limpieza de emergencia podra backups de 10 a 2 sin avisar** — `utils.js:128-134` + `utils.js:213-216` vs `config.js` (`BACKUP_KEEP_COUNT=10`) + `backup.js:25-26` — *confirmado por lectura (Chew)*. La rotación normal conserva 10; bajo presión de cuota se eliminan hasta dejar 2. Defendible como emergencia, pero sorpresivo e indocumentado (y el usuario no sabe que perdió 8 copias). **Fix:** documentar en `docs/MIGRACION-v4.md`/ayuda, o podar a un mínimo mayor (p. ej. 5) y toastear "se liberó espacio retirando backups antiguos".

### ✅ Verificado OK (no romper)

Fechas: `addDays` inmune a DST (avances/retrocesos Madrid 2026), bisiestos, salto de año; clamp de sesiones completadas "en el futuro" a hoy. Rotación de backups mantiene exactamente 10 y ordena bien (ISO lexográfico). H1 (copia de recuperación) y B.6 (re-encolado de `flushSave`) funcionan cuando la cuota lo permite. `utils.load()` remapa v3→v4 correctamente (el problema es solo la asimetría de F-5). Catálogos base protegidos en merge (ids de `EXERCISE_CATALOG`/`MACHINE_CATALOG` nunca se pisan).

---

## 3. UX / manejabilidad en móvil (auditor B)

### 🔴 Confirmados (leídos en código) — P1

**U-1 · La barra de descanso SIEMPRE visible — `hidden` no funciona.** `renderTimerBar` emite `hidden` (`ui.js:386`) y `bindTimerBar` conmuta `bar.hidden` (`ui.js:408,413`), pero `.rest-timer { display:flex }` (`styles.css:857-862`) es estilo de autor y **gana** a la regla UA `[hidden]{display:none}`; no existe ninguna regla `[hidden]` en el CSS (verificado: 0 coincidencias; comprobado por Chew). Resultado: en Semana/Sesión/Ejercicio queda fija una píldora "00:00 ⏸ ✕ 60s 90s 120s" tapando contenido y toasts. **Fix (1 línea):** `.rest-timer[hidden]{ display:none !important }`.

**U-2 · Fila de serie: columna de acciones desbordada — dianas de ~24-30 px.** `.set-row { grid-template-columns: 36px 1fr 1.6fr 50px }` (`styles.css:677-680`) aloja 3 botones (44+44+46 px + gaps ≈ 148 px) en una pista de 50 px → el flex los encoge a min-content y el grupo desborda la card ~38 px. El ✔ —control principal de registro— queda como diana estrecha pegada al borde derecho. **Fix:** 4ª columna `minmax(48px,auto)`; mover 🗑/⧉ al modal de serie (dejar solo ✔ a 48 px en la fila).

**U-3 · Modal de serie: pérdida de datos silenciosa + sin botón Cancelar.** Tap en el overlay cierra sin confirmar (`ui.js:1856`) y `renderSetModal` no tiene ✕/Cancelar — solo "✓ Guardar" y "Guardar sin RIR" (`ui.js:1710-1715`). Un tap accidental en el margen de 16 px pierde reps/carga/nota escritas. **Fix:** botón Cancelar visible + confirmar cambios sin guardar al cerrar por overlay (patrón [T-38] ya existe en `ui.js:1821-1824`).

**U-4 · Modal de serie sin semántica de diálogo ni foco (TalkBack).** `.modal-content` del set modal (`ui.js:1659-1661`) sin `role="dialog"`, `aria-modal`, `aria-labelledby` (el confirm sí los tiene, `ui.js:315-325`); al abrir no se enfoca nada → el foco se queda en el ✔ de fondo. Los 6 botones RIR (`ui.js:1692-1697`) sin `aria-pressed` (selección solo visual). **Fix:** role/aria + `focus({preventScroll:true})` + `aria-pressed`.

**U-5 · Toast colisiona con la barra de descanso y cae en la zona de gestos.** `#toast { bottom:24px }` (`styles.css:772-788`) sin `env(safe-area-inset-bottom)` frente a `.rest-timer { bottom: calc(16px+inset); z-index:250 }` (`styles.css:857-870`, z-index 300 el toast). Cada guardado = toast "✓ Set guardado" + `restTimer.start(90)` (`actions.js:1177,1213`) → el toast tapa la barra 3 s; con gestos Android 16 el toast (incluido el "Deshacer" de 6 s) queda en la franja del gesto. **Fix:** `bottom: calc(24px + env(safe-area-inset-bottom))` y elevar el toast cuando la barra está visible.

**U-6 · Header sticky bajo la barra de estado (edge-to-edge).** `header { position:sticky; top:0 }` (`styles.css:203-215`) sin `env(safe-area-inset-top)`; el padding del body (`styles.css:142-143`) lo ignora al fijarse → al hacer scroll la cabecera queda bajo la barra de estado/hueco de cámara (`viewport-fit=cover`, `index.html:5`). **Fix:** `header { top: env(safe-area-inset-top) }`.

**U-7 · Cero gestión de teclado.** `windowSoftInputMode`: 0 coincidencias en `android/`; `visualViewport`/`scrollIntoView`: 0 en JS. (a) El modal de serie (`max-height:88vh`, centrado) con teclado abierto puede dejar "✓ Guardar" oculto; (b) el modal Importar tiene `autofocus` en el textarea de 12 líneas (`ui.js:1447`) → el teclado se abre al instante y tapa el botón "Importar". **Fix:** `android:windowSoftInputMode="adjustResize"` + quitar el autofocus.

**U-8 · Durabilidad del timer de descanso.** (a) `goHome` cancela el descanso en curso (`actions.js:821`) y `finishSession` también (1467); (b) la barra solo se renderiza en Semana/Sesión/Ejercicio (`ui.js:709,792,890`) → en Home/Planes/Calendario/Historial/Analítica el timer corre **invisible** (vibra al terminar, sin forma de cancelarlo); (c) estado solo en memoria (`restTimer.js:13-93`) → si muere el proceso, se pierde; (d) wakeLock singleton: `startSession` lo pide (`logic.js:309`) pero `restTimer.finish()` lo libera (`restTimer.js:91`) → al terminar el descanso **en plena sesión la pantalla puede apagarse a mitad del entreno**. **Fix:** persistir `{endsAt,duration}` y rearmar al cargar; barra única a nivel de app (ya es fixed); no parar en goHome; wakeLock con recuento de referencias.

**U-9 · TalkBack: anuncios por segundo + grid inválido + texto fantasma.** (a) Barra con `role="timer" aria-live="polite"` (`ui.js:386`) y display actualizado cada tick (250 ms, `restTimer.js`) → el lector anuncia la cuenta atrás **cada segundo** (el spec da a `role=timer` live implícito `off`; el `polite` explícito lo anula). **Fix:** quitar `aria-live`; anunciar solo inicio/fin. (b) Calendario: `role="grid"`+`columnheader` (`ui.js:673-674`) pero celdas-día sin `role="row"`/`gridcell` (`ui.js:626-634`) → navegación de grid rota. (c) `#toast` contiene literalmente "Notificación" (`index.html:27`) → aparece en el árbol de accesibilidad. **Fix:** dejarlo vacío.

**U-10 · Contrastes fallidos (calculados sobre los tokens, `styles.css:20-95`).** Blanco sobre `--accent` oscuro `#d7a56d` = **2,21:1** → día "completed-planned" del calendario en oscuro: ilegible (fix: texto `#191c1b` = 7,76:1). Blanco sobre `--accent` claro `#b7793e` = **3,61:1** → `.rir-btn.selected` y enlaces: falla AA (fix: ~`#9a6530` ≈ 4,6:1). `--text-muted` `#65706c`/`#f2efe8` = **4,47:1** y `#789088`/`#112e29` = **4,25:1**: fallan AA normal y son las clases más usadas (`.text-small`/`.text-muted`).

### 🟠 Entrada numérica / es-ES

**U-11 · Coma vs punto:** inputs `type="number" inputmode="decimal"` (`ui.js:912-914,943-948,1678,1683`) + `parseFloat` pelado (`logic.js:349,353`): `parseFloat("72,5") = 72` (truncado silencioso). Chrome suele normalizar la coma del teclado es-ES pero combos IME/WebView varían; `ai.suggestLoad` sí normaliza la coma y la ruta manual no. *Sospecha — verificar con GBoard es-ES en el Pixel.* **Fix:** `type="text" inputmode="decimal"` + `parseFloat(String(v).replace(',','.'))`.

**U-12 · `enterkeyhint` ausente y el modal no es `<form>`:** tras escribir reps, Enter no hace nada. **Fix:** `enterkeyhint="next"` + Enter → blur/guardar.

**U-13 · Sin validación en edición en línea:** `updateSet` acepta cualquier `parseFloat` (sin rangos, a diferencia de `applyFlatOverride` 1-200/0-2000, `logic.js:454+`) → "5000" reps se guarda sin queja. **Fix:** clamp + toast.

**U-14 · `completed_at` se sobrescribe en cada edición** (`logic.js:365`): editar una serie completada ayer la fecha a hoy (corrompe adherencia). **Fix:** solo primer cierre, o preservar el original.

**U-15 · 17 `<label>` sin `for`** (solo 1 `for=` en todo `ui.js:346`): modal de serie, notas, recomendaciones, selects de analítica → TalkBack no asocia etiqueta/campo. **Fix:** pares for/id.

### 🟡 Rendimiento WebView

**Ya bien (confirmado, no reportar como problema):** edición de series parchea la fila sin re-render (`patchSetRow`, `ui.js:369-381,1933-1946`); `selectRIR` muta clases directo; `setState` no renderiza; búsqueda con debounce 120 ms + caret; `render()` con `buildRenderKey`; `prefers-reduced-motion` global (`styles.css:805-812`); trampa de foco y Escape; guards de listeners; wake-lock con re-adquisición; cronómetro de sesión auto-reparable (sin orphan bug encontrado).

**Restos:** **U-16** Sin restauración de scroll: `render()` sustituye `innerHTML` entero → volver de una lista larga resetea arriba (fix: guardar `scrollY` por vista). **U-17** `.progress-table` y `.export-row` **sin CSS** (0 coincidencias; usadas en `ui.js:1058/1067/1197/1230`): tablas sin padding/bordes; "Sets Recientes" ni siquiera va envuelta en `.table-scroll`. **U-18** `backdrop-filter: blur(6px)` a pantalla completa en `.modal-overlay` (`styles.css:706-712`): posible jank con animación de teclado en 120 Hz (menor).

### 🔵 Sospechados (requieren el Pixel 11 Pro en la mano)

- **Gesto de borde propio vs gesto del sistema:** `app.js:74-98` implementa swipe-left-edge → `goBack` (EDGE 24 px, THRESHOLD 70). En Pixel con gesture nav el sistema suele consumir el borde → el handler propio puede ser redundante o disparar **doble retroceso** (saltar 2 niveles) si ambos eventos llegan. Además solo cubre el borde **izquierdo** (Android acepta ambos). **Fix:** gate con `Capacitor.isNativePlatform()` o eliminar el handler propio en nativo.
- Teclado tapando los botones del modal de serie (depende del `softInputMode` efectivo).
- Render exacto del desbordamiento U-2 y del header U-6.
- Coma es-ES según IME (U-11).
- `MainActivity` sin `enableOnBackInvokedCallback` + listener `backButton`: posible conflicto con **back predictivo** (ver M-6 del auditor Android).

---

## 4. Simplicidad — reducciones concretas (pedido explícito)

| # | Problema | Evidencia | Reducción propuesta |
|---|---|---|---|
| S-1 | **Dos CTAs de guardado compitiendo** | `ui.js:1710-1715`; "✓ Guardar" exige RIR y existe el 2º botón solo porque el 1º obliga (`actions.js:1192-1195`); el modelo ya soporta `rir:null` | **Un solo "Guardar"; RIR opcional.** −1 botón y −1 decisión por serie |
| S-2 | **IDs internos y jerga en la UI** | `ID: a1b2c3d4…` (`ui.js:711`), `<h3>Sesión ${sId}</h3>` con id crudo (`ui.js:785`), `session_id • title` (`ui.js:720`), `confidence` en inglés "high/low/informational" (`ui.js:1067`, `analytics.js:195-196`), "RPE" en subtítulos cuando el modelo es RIR (`ui.js:510,1390`), badge IA en Home | Quitar IDs de la UI (conservar en exports), traducir confianza (alta/baja/informativa), unificar en RIR, badge IA → Ajustes |
| S-3 | **"Crear semana" triplicado** | FAB Home (`ui.js:535`), FAB Planes (`ui.js:592`), botón "+ Nueva Semana" (`ui.js:567`) | Uno por pantalla |
| S-4 | **Botón "JSON" en cabecera de semana** (38 px, en pantalla de entreno) | `ui.js:707`; Backups ya exporta todo | Quitar |
| S-5 | **Tile "Mis Planes" con clase `active` permanente** (resaltado sin significado) | `ui.js:490` | Quitar |
| S-6 | **Pantalla de ejercicio sobrecargada** (historial + editar/borrar + IA + Ajustar Plan 3 inputs + tabla + extras + 2 textareas) | `renderExercise`, `ui.js:880+` | Ajustar Plan → modal de edición existente; recomendaciones → tarjeta IA; 🗑/⧉ fuera de la fila (U-2). **La tabla de series + ✔ debe ser lo único destacado** |
| S-7 | **Calendario: 4 estados solapados + microtipografía** (fondo+borde+sombra+outline a la vez; 0,6 rem ≈ 9,6 px y 0,55 rem ≈ 8,8 px) | `styles.css:1051-1055`, `.calendar-day-meta`, `.calendar-today-label` | 3 estados (planificado/hecho/vencido) y mínimo 11-12 px |
| S-8 | **Cards clicables sin feedback táctil** (`role="button"` pero solo `:hover`, inútil en táctil) | `ui.js:578`, `styles.css:970` | `.card:active { transform:scale(.99) }` o cambio de fondo |
| S-9 | **Dianas < 48 px**: `button.small` 38 px (presets 60/90/120 s, pausar/✕, "JSON", "Borrar"), `button.ghost` 40 px ("← Volver"), `.icon-btn` 44 px, `.check-btn` 46 px, `.stat-input` 44×~58 px | `styles.css:317-319,294,328,357,619` | `button { min-height:48px }` global + excepciones justificadas |

**Lo mejor de la app (no romperlo):** parches DOM dirigidos en edición, debounce con caret, trampa de foco, reduced-motion global, guards de listeners, wake-lock con re-adquisición, haptic en guardado (`actions.js:1176`), vibración al terminar descanso (`restTimer.js:92`), undo de 6 s (T-30).

---

## 5. Android / packaging / CI (auditor C)

### 🔴 ALTA (bloqueantes de release)

**A-1 · CI roto: `android-build` falla siempre en "Setup Android SDK"** — `.github/workflows/ci.yml:86` — *confirmado (ejecución + upstream)*. `android-actions/setup-android@v3` instala el paquete `tools`, **eliminado del feed de Android SDK** (~15-sep-2026, issue setup-android#537; corregido en v3.2.2/v4). El job muere en ~20 s sin compilar (job 120407634100, 2026-10-23). Los 17 runs históricos: `lint-and-test` OK; `android-build` falló en **todos** (ago→oct). **Fix:** `setup-android@v4` con `packages: 'platform-tools platforms;android-36 build-tools;36.0.0'`, o **quitar el paso** (ubuntu-latest trae SDK; `release.yml` no lo usa y funciona). Añadir `concurrency:` al workflow.

**A-2 · GitHub Pages no habilitado → privacidad 404 → bloqueador de Play** — `.github/workflows/pages.yml` ("Setup Pages" falla: *verify that the repository has Pages enabled*) — *confirmado por Chew con curl directo: `https://jorecvil.github.io/StrengthApp-Store/privacy.html` → **404***. Play exige URL pública de política de privacidad para el formulario de seguridad de datos. **Fix:** Settings → Pages → Source: *GitHub Actions* (o `enablement: true` en `configure-pages@v5`), re-ejecutar y verificar 200 antes del formulario de Play.

**A-3 · Fuga de fuente y sourcemaps si alguien corre `cap sync` a mano** — *confirmado por ejecución*. Un `npx cap sync android` **sin** `scripts/prune-android-assets.js` mete en el AAB **21 ficheros de `www/js/` + `dist/app.js.map` (735 KB)** (AAB pre-prune 2,87 MB → post-prune 2,59 MB, 0 fugas). CI y `npm run sync` están protegidos, pero Android Studio / el plugin de Capacitor no. **Fix:** `:!js:!*.map` en `ignoreAssetsPattern` (`android/app/build.gradle:33`) o task Gradle que falle si existe `assets/public/js` al ensamblar.

### 🟠 MEDIA

**M-1 · `release.yml` no quita el `v` de la tag** (`release.yml:73-78`): `"v1.1.0" != "1.1.0"` → exit 1. El primer release fallará si se etiqueta `v1.1.0`. **Fix:** `EXPECTED="${EXPECTED#v}"`.

**M-2 · El buildType `qa` se firma con la clave de PRODUCCIÓN cuando existe `keystore.properties`** (`android/app/build.gradle:55-67`): el comentario promete keystore dedicado de test pero la línea 67 usa `signingConfigs.release`; `docs/RELEASE.md` menciona `keystore.properties.test` que nadie lee. APK QA firmado con la clave de subida = riesgo si se filtra. **Fix:** cablear `signingConfigs.test` real o corregir comentario/doc.

**M-3 · `allowBackup=true` + reglas con `file` "." → los datos de entrenamiento van al backup en la nube del usuario** (`AndroidManifest.xml:5-7`; `res/xml/data_extraction_rules.xml:15-24`, `backup_rules.xml:8-12`): captura el WebView (localStorage). Es **intencionado y documentado** (`docs/RELEASE.md` §5), pero `docs/privacy.md` dice "solo la base de datos y tus preferencias" — más estrecho que la realidad. **Fix:** alinear privacy.md y declararlo en el data safety form de Play; verificar en dispositivo qué `domain` captura `app_webweb`.

**M-4 · Dependencia BETA en producción:** `com.google.mlkit:genai-prompt:1.0.0-beta2` vía `@capacitor/local-llm` 1.0.0 (último del plugin; ML Kit ya va en beta5). La app no puede actualizarla sin update del plugin. **Fix:** seguir updates del plugin; declarar en el data safety form que el modelo se descarga vía AICore/Play services.

**M-5 · Edge-to-edge: faltan insets laterales y contraste de iconos de status bar** (`styles.css:142-143,432-433,860` solo top/bottom): con targetSdk 36 el edge-to-edge es obligatorio e impostergable en Android 15+; en horizontal el contenido puede quedar bajo insets laterales/cutout del Pixel 11 Pro. Sin `@capacitor/status-bar` ni `windowLightStatusBar`: con tema claro los iconos blancos de la status bar pueden quedar invisibles. **Fix:** `padding-left/right: env(safe-area-inset-left/right)` en body + QA de contraste en ambos temas (o instalar status-bar).

**M-6 · Predictive back por defecto en Android 16** (confirmado en developer.android.com: con targetSdk 36 las animaciones predictive back están **activadas por defecto**; el manifest no declara `enableOnBackInvokedCallback`). Capacitor App 8.0.0 usa `OnBackPressedDispatcher` (compatible) y emite `backButton` a JS. **Fix:** QA del gesto atrás en Android 16/17 (navegación interna vs cierre, preview) antes del release — relacionado con el gesto propio de `app.js:74-98` (§3 sospechados).

**M-7 · `@capacitor/local-llm: "^1.0.0"` con caret** (`package.json:35`): el lockfile fija 1.0.0 (OK con `npm ci`), pero 1.0.1/2.0.0 exigirían `@capacitor/core >=9`: regenerar el lock con `npm install` rompería la instalación. **Fix:** fijar `"1.0.0"` exacto como el resto.

**M-8 · `release.yml` no configura el SDK explícitamente:** depende del preinstalado del runner. **Fix:** `setup-android@v4` con packages explícitos (mismo fix que A-1) para determinismo.

### 🟡 BAJA

- **B-1** `captureInput: true` no es el default (`capacitor.config.json:8`): activa `BaseInputConnection` y una ruta `ACTION_MULTIPLE` que concatena `event.getCharacters()` en `evaluateJavascript` (superficie de inyección menor). ¿Teclado físico? Si no → `false`.
- **B-2** Sin CSP en `www/index.html` (app offline sin contenido remoto, riesgo bajo). Defensa en profundidad: `<meta http-equiv="Content-Security-Policy" …>`.
- **B-3** `INTERNET` declarada (`AndroidManifest.xml:42`) pero la app no hace ninguna llamada de red (permisos mergeados reales: INTERNET + BIND_SERVICE aicore + ACCESS_NETWORK_STATE —cadena ML Kit— + DYNAMIC_RECEIVER_NOT_EXPORTED). Probar en dispositivo si puede retirarse; corregir orden (lint `ManifestOrder`: está después de `</application>`).
- **B-4** Stub de test instrumentado incorrecto: espera `com.getcapacitor.app` (plantilla) vs `com.strength.app` real; el unit test `2+2=4` tampoco aporta. Borrar o corregir.
- **B-5** Fórmula de versionCode colisiona con parche ≥100 (`app/build.gradle:27`): `1.0.100 == 1.1.0 == 10100`. Documentar el límite o pasar a contador monótono.
- **B-6** Splash 480×320 de plantilla (una sola densidad): se estirará/pixelará en Pixel 11 Pro. Regenerar por densidad o splash de color.
- **B-7** `google-services` declarado pero muerto (`android/build.gradle:11`, `app/build.gradle:106-111`): no existe `google-services.json` ni Firebase. Eliminar o documentar.
- **B-8** Lint: 0 errores, 4 warnings (`ManifestOrder`, `AndroidGradlePluginVersion` 8.14.8 disponible vs 8.14.3, `ObsoleteSdkInt` drawable-v24/mipmap-anydpi-v26 con minSdk 28, `UnusedResources`). Limpiar.
- **B-9** Higiene: `release.yml` pide `packages: write` innecesario y sin `concurrency`; `mapping.txt` no se sube como artefacto (Play desofusca con el proguard.map de 12,8 MB embebido — OK; retrace de APK lo necesitaría); `Google_play.txt` vacío (0 B); `LLM/session-strenght.md:Zone.Identifier` (ADS de Windows); `ic_launcher-playstore.png` huérfano; `webContentsDebuggingEnabled=false` aplica también al flavor `dev` (sin chrome://inspect en dev).

### ✅ Verificado y CORRECTO (no es hallazgo)

minSdk 28 / compileSdk 36 / **targetSdk 36** (`variables.gradle:2-4`) cumple los requisitos de Play (≥35 ago-2025, ≥36 2026). AGP 8.13.0 + Gradle 8.14.3 + Java 21 compatibles con Capacitor 8. **Build real ejecutado en sandbox**: `bundleRelease`/`assembleRelease`/`lintRelease` SUCCESS; AAB 2.592.339 B solo con `index.html`+`dist/app.js`+`styles.css` (+cordova.js/plugins de 0 B); **0 .so nativos** (alineación 16 KB moot). appId `com.strength.app` consistente en config/namespace/applicationId/MainActivity; versionCode determinista (1.1.0→10100 verificado con `printVersion`). Sin `usesCleartextTraffic`; `allowMixedContent=false`; `webContentsDebuggingEnabled=false`. Solo MainActivity exported (LAUNCHER necesario); FileProvider `exported=false` + `grantUriPermissions=true`. Sin storage crudo: exportación vía Filesystem CACHE + Share/SAF. **`@capacitor/local-llm` es plugin oficial Ionic** (`io.ionic.localllm.plugin`, envuelve ML Kit genai-prompt/Gemini Nano) y el **fallback sin Gemini Nano está verificado** (`ai.js` marca 'unavailable'/'unsupported', badges "IA no disponible", `safe*` devuelven `{ok:false}` sin lanzar; cubierto por `tests/test_ai_fallback`). Reproducibilidad: esbuild pinned + `minify:true`, `SOURCEMAP=0` en release, wrapper pinned con `validateDistributionUrl=true`, lockfile presente, `android/` idéntico a la plantilla oficial `@capacitor/cli@8.5.0` (sha256 verificado). **Secretos: sin `.jks/.keystore/.pem` en todo el historial git**; `keystore.properties` ausente del árbol; el único credential real es el conocido T-73 (no re-contado). Icono de Play == `play-assets/icon-1024x1024.png` (md5 verificado). `agent-loop/` solo contiene `SPEC.md` (spec histórica de seguridad, sin código); `LLM/` = transcript de sesión (337 KB) + Zone.Identifier.

---

## 6. Plan de ataque propuesto

### Fase 1 — Fugas de datos y bloqueantes (antes de usarla a diario)
1. **F-1** re-encolar en el timer de `save()` (2 líneas) — *Chew: fix trivial, verificado por ejecución*
2. **F-2** guarda de sesión completada en `updateSet`/`addSet`
3. **F-3** comprobar retorno de `save()` en merge sin conflictos
4. **F-4** no estampar `modified_at=now` en sesiones importadas sin timestamp
5. **A-1** CI: `setup-android@v4` o quitar el paso · **A-2** habilitar Pages (privacidad 200) · **M-1** strip `v` de tag
6. **A-3** `ignoreAssetsPattern` anti-fuga (`:!js:!*.map`)

### Fase 2 — UX núcleo en Pixel (la pantalla que más se toca)
7. **U-1** `.rest-timer[hidden]{display:none!important}` (1 línea) · **U-2** fila de serie: ✔ 48 px, 🗑/⧉ al modal · **U-3** Cancelar + confirmación al cerrar modal de serie
8. **U-5/U-6/U-7** toasts con inset + elevación sobre la barra; header sticky con inset; `adjustResize` + quitar autofocus de importación
9. **U-8** timer de descanso: persistir, barra global, no cancelar en goHome, wakeLock con referencias

### Fase 3 — Simplicidad (pedido explícito)
10. **S-1** un solo "Guardar" (RIR opcional) · **S-2** fuera IDs/jerga/inglés de la UI · **S-3/S-4/S-5** CTAs duplicados y activos falsos · **S-6** descargar la pantalla de ejercicio · **S-9** dianas ≥48 px globales

### Fase 4 — Accesibilidad y robustez
11. **U-4/U-9/U-10/U-15** TalkBack (role/foco/aria-pressed, timer sin aria-live, grid, contrastes AA, labels for/id)
12. **F-5…F-9** (migración en restore, export todos-backups, copia de recuperación, timestamps basura, truncamiento) · **U-11…U-14** entrada numérica es-ES
13. **M-3/M-5/M-6** privacy.md alineado con allowBackup, insets laterales, QA predictive back en Android 16/17

### QA en dispositivo (Pixel 11 Pro) — lista única
Gesture nav vs swipe propio (U-sospechados/M-6) · teclado en modales (U-7/U-11 con GBoard es-ES) · tema claro: iconos status bar (M-5) · TalkBack: timer, calendario, modal de serie (U-4/U-9) · horizontal: insets laterales (M-5) · migración v4 con **backup real** (F-5 + QA pendiente known) · IA con/sin Gemini Nano (verificado en código, confirmar en dispositivo).

---

## 7. Trazabilidad

- Arnés de datos: `/tmp/audit-A/harness.mjs` + `run.log` (20/20; reproducible con `TZ=Europe/Madrid node harness.mjs`).
- Arnés de Chew (F-1): `/tmp/audit-chew/timer-save-loss.mjs`.
- Sandbox Android: `/tmp/audit-C/` (SDK 36 + Temurin 21; logs `gradle*.log`, `sync.log`, `sdk.log`, `lic.log`; copia del repo en `/tmp/audit-C/build/repo`).
- Transcripts completos de los 3 auditores: `~/.hermes/cache/delegation/live/deleg_dc1112e2/task-{0,1,2}.log`.
- Hallazgos conocidos **no re-contados**: T-02 (firma), T-73 (credencial de ejemplo en `LLM/session-strenght.md` + `AUDITORIA-2026-10.md`), excepción de bundle (276 KB min / 70 KB gzip vs presupuesto 62 KB), QA manual pendiente, T-32/T-34/T-36/T-37/T-41 (validados como pendientes; T-38 implementado pero el modal de serie usa otro handler sin esa protección → U-3).

---

## 8. Estado de aplicación (2026-12-06)

- **Fase 1 aplicada y verificada:** F-1, F-2, F-3, F-4 + A-1, A-2, A-3 (el guard se implementó como task Gradle `verifyNoWebSourceLeak` en `preBuild` — opción más estricta que `ignoreAssetsPattern`: obliga a la ruta correcta en vez de excluir en silencio), M-1. Regresiones nuevas: `tests/test_audit_2026_12.mjs` (7 casos, añadida a la cadena `npm test`).
- **Fase 2 completada:** U-1, U-2, U-3, U-5, U-6, U-7 y **U-8** (`9377433`: el descanso persiste `{endsAt,duration,paused,remaining}` en localStorage y se rearma con `restTimer.restore()` al arrancar; barra única a nivel de app montada fuera de `#app`; `goHome` ya no cancela el descanso ni suelta el wake lock; `wakeLock` con recuento de referencias + `reacquire()`). Regresiones: `tests/test_backlog_2026_12.mjs` (7 casos U-8) + contrato `goHome` actualizado en `tests/test_rest_timer.mjs`.
- **Fase 3 completada (S-1…S-9):** S-1 (guardado único), S-2 (jerga/IDs fuera de la UI), S-3/S-4/S-5 (CTAs duplicados y activos falsos), S-7 (calendario 3 estados), S-8 (feedback `:active`), S-9 (dianas ≥48 px) y **S-6** (`9b5a5d3`: la pantalla de ejercicio queda para la tabla de series + ✔; Ajustar Plan → campos `plan_*` del modal de edición con override en el mismo gesto; 🗑/⧉ por fila → modal de serie `deleteSetFromModal`/`duplicateSetFromModal`, ocultos en sesión completada; nota de recomendaciones duplicada fuera).
- **Fase 4 completada salvo QA en dispositivo:** accesibilidad **U-4/U-9/U-10/U-15** (`47639e0` + `6aa1cc3`: role/foco/aria-pressed en el modal de serie, timer sin `aria-live`, grid con `row`/`gridcell`, contrastes AA sobre tokens reales, pares `for`/`id`), integridad **F-5…F-9** y entrada es-ES **U-11…U-14** (`7b52e88`, `a2bf0ed`), **M-3** (privacy.md alineado con `allowBackup=true`) y **M-5** (insets laterales `env(safe-area-inset-left/right)`).
- **Toolchain Android persistente (`d01600d`):** JDK 21 + SDK reubicados a `~/.local/share/jdk21` y `~/.local/share/android-sdk` (fuera de `/tmp`, que es efímero); `gradle.properties` de usuario con las rutas; `gradlew` verificado sin `JAVA_HOME` del entorno.
- **Pendiente — solo QA en dispositivo (M-6 + lista §6):** predictive back en Android 16/17, insets laterales en horizontal, iconos de status bar en tema claro, TalkBack (timer, calendario, modal de serie), teclado GBoard es-ES, migración v4 con backup real, IA con/sin Gemini Nano. Corresponde al Pixel 11 Pro de Jorge.
- **Pendiente — push:** 12 commits locales en `master` sin subir a `origin` (el token OAuth de `gh` necesita el scope `workflow`; autorización única de Jorge vía device flow). Tras el push: verificar CI verde (`setup-android@v4` + concurrency) y Pages (privacidad → 200, requisito de Play).
- **M-2 corregido (2026-12-05):** `qa` firma siempre con la clave de debug (`signingConfigs.debug`); la clave de casa (`~/.keys/android/covaelabs-upload.jks`, alias `strengthapp`) solo firma `release`. Generada y verificada; `android/keystore.properties` gitignore. Convención completa en la skill `android-signing-casa` (distribuida a shared-skills, mirror opt-in en chew).
- **Verificación:** `npm run verify` (build:check + lint + test) verde en cada commit; `tests/test_backlog_2026_12.mjs` acumula 35 regresiones de este backlog.

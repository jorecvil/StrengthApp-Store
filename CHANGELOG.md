# Changelog

Todas las fechas en formato ISO (`YYYY-MM-DD`).

## [1.6.2] — Pantalla del día (2026-12-21)

- Edición del día desde Semana con retorno automático al guardar.
- Lista compacta de ejercicios con progreso y acceso directo desde cada fila.
- Detalles del día en pantalla completa con objetivo, duración y notas.
- Al marcar el fin de un ejercicio se vuelve al día y se destaca el siguiente pendiente.

## [1.6.1] — Entrenamiento y ajustes (2026-12-21)

- Inicio manual del entrenamiento y tarjeta de inicio más compacta.
- Lista de series con plan, referencia anterior, registro de hoy y RIR opcional.
- Comparación por serie con búsqueda en sesiones anteriores, historiales agrupados y equipos equivalentes.
- Ajustes por secciones y contador de descanso opcional que conserva los tiempos por ejercicio.

## [1.6.0] — Comparación de series y Health Connect (2026-12-21)

- Referencia por serie, variante y equipo con diferencias en kg y repeticiones y RIR anterior cuando está disponible.
- Exportación opcional de sesiones de fuerza a Health Connect en Android, manual o automática al finalizar, con control del permiso de escritura.

## [1.5.0] — Mapa muscular y entrenamiento personalizado (2026-12-20)

- Mapa interactivo, calendario de constancia, resumen mensual, objetivos y récords por repeticiones.
- Fotos en el selector, configuración de equipo y referencias entre gimnasios.
- Registro rápido, vista sencilla, superseries, descensos y perfil opcional para preparar planes.
- Android con intercambio opcional entre dos archivos, widget de hoy y notificación de descanso.

## [1.4.0] — Planificación, gimnasio y recuperación (2026-12-20)

- Informe para preparar la próxima semana con instrucciones editables y hasta tres semanas adicionales.
- Resumen por grupo muscular, cumplimiento de series, RIR y aviso de posible estancamiento.
- Modo gimnasio con controles grandes, referencia anterior, descanso configurable y cambio de equipo por serie.
- Selector de variantes con búsqueda, alias recordados, fotos locales y alternativas por material.
- Copias programadas al abrir, recuperación previa a importaciones y guardado manual mediante el selector de documentos de Android.

## [1.3.0] — Biblioteca y revisión semanal (2026-12-20)

- Biblioteca ampliable con alias, favoritos, gimnasios, variantes y agrupación reversible de historiales.
- Edición por CSV, intercambio de biblioteca por JSON y catálogo compacto por gimnasio.
- Revisión previa de planes, resolución de ejercicios y equipos nuevos y protección de sesiones iniciadas.
- Informe semanal con plan, ajustes, resultados y notas opcionales.
- Retirada de Gemini Nano y del complemento de IA local de Android.

## [1.2.0] — Progreso y registro de entrenamientos (2026-12-20)

- Inicio con acceso a la sesión en curso, racha y progreso semanal.
- Análisis e historial con gráficas interactivas, metas por variante y comparativas.
- Ajustes rápidos de carga y repeticiones, repetición de series y deshacer antes de guardar.
- Resumen con récords y opción de compartir imagen o exportar JSON.
- Navegación inferior y vibración de guardado configurable.

## [1.1.2] — Fix: cambiar máquina y plan a la vez perdía el plan (2026-12-16)

Al editar un ejercicio y cambiar **a la vez** la máquina y el plan
(series/reps/kg), el cambio de plan se perdía en silencio: la app mostraba
«✓ Guardado» pero el plan quedaba como estaba.

### Corregido

- **Máquina + plan en el mismo guardado**: `editExercise` cambia el
  `exercise_id` (la clave de variante incluye la máquina), pero `submitForm`
  seguía aplicando el plan con el `exerciseId` **viejo** que traía el
  formulario → no encontraba el ejercicio y `applyFlatOverride` no hacía nada.
  Ahora `editExercise` devuelve el id nuevo y `submitForm` lo usa para
  `getExercise`/`applyFlatOverride` (con respaldo al id viejo). Verificado
  end-to-end: máquina y plan persisten juntos en `localStorage`. Los tests
  S-6c/S-6f (mock de `editExercise`→`undefined`) siguen en verde gracias al
  respaldo.

## [1.1.2] — Cuadro único de notas y recomendaciones, reorden y ajustes móviles (2026-12-14)

Refactor de la pantalla de detalle de ejercicio con el feedback de Jorge
(capturas 2026-12-14): «Recomendaciones» y «Notas del Ejercicio» se muestran
ahora en un único cuadro y la pantalla se reordena para leerse mejor en móvil.

### Cambiado

- **Cuadro único «Notas y recomendaciones»**: los dos textarea (recomendaciones
  y notas) se funden en uno solo (`#ex_notes_input`, 4 filas) que guarda en
  `notes` (límite 2000). Lo que hubiera en `recommendations` se muestra de
  respaldo en el mismo cuadro hasta el primer guardado: ningún texto se pierde.
- **✨ IA añade, no pisa**: `aiApplyRecommend` deja de escribir en
  `recommendations` y añade su sugerencia al final de `notes`.
- **Reorden de la pantalla de ejercicio**: el cuadro de notas/recomendaciones
  queda arriba, la tabla de Series en medio y «✎ Editar y plan» / «🗑 Eliminar»
  debajo de las series.
- **Cabecera compacta**: el header baja a 57 px (chips de 44 px por decisión
  explícita de Jorge; el resto de la app conserva la diana táctil de 48 px).

### Corregido

- **Valores del plan desalineados**: «PLAN» quedaba a la derecha bajo una
  cabecera centrada; ahora los valores se centran bajo su etiqueta.
- **Cada serie en una sola línea en ≤420 px**: la grid apilaba Plan y Real;
  ahora `28px minmax(0,0.8fr) minmax(0,1.6fr) 48px` mantiene la serie en una
  línea sin desborde (verificado a 360 y 320 px).

### Añadido

- Regresión S-6e con caso de respaldo: sin notas, el cuadro fusionado muestra
  las recomendaciones. S-6e y U-15 actualizados al cuadro único.

## [1.1.2] — Modal de serie compacto y sin desbordes (2026-12-14)

Corrección de la pantalla de guardado de serie (captura de Jorge 2026-12-13):
la fila RIR desbordaba la tarjeta («4+» fuera del borde) entre ~421 y ~475 px,
los campos Reps/Carga medían distinto (el botón ✨ de IA restaba 56 px a Carga)
y el modal exigía scroll en móvil (~1040 px de contenido en ~766 px visibles).

### Corregido

- **Fila RIR sin desbordar**: `repeat(6, 1fr)` no permitía encoger las columnas
  por debajo de su min-content; ahora `repeat(6, minmax(0, 1fr))` + `min-width: 0`
  en los botones. El «4+» ya no se sale de la tarjeta.
- **Reps y Carga con el mismo ancho**: el botón ✨ pasa a ser la tercera columna
  de una grid `1fr 1fr 48px`; antes restaba 56 px al campo de Carga.
- **El modal cabe sin scroll en móvil**: de ~1040 px a ~680 px de contenido a
  360×800. El Cancelar pasa a un ✕ en la fila de título (mismo `closeSetModal`,
  protección U-3 intacta) y 🗑/⧉ suben a esa fila; paddings y márgenes reducidos.

### Cambiado

- Etiqueta RIR acortada a «¿Cuántas repeticiones te quedaban? (RIR · opcional)»;
  la pista «toca de nuevo para quitarlo» vive en el atributo `title` del grupo.
- El título del modal pasa de «✓ Guardar Set X de Y» a «Set X de Y» (el CTA
  «✓ Guardar» ya indica la acción).

### Añadido

- Regresiones en `tests/test_set_modal_compacto.mjs` (grid RIR con minmax, grid
  de 3 columnas, fila de título ✕/🗑/⧉, solo-lectura en sesión completada).

## [1.1.1] — Manejabilidad en pantalla de móvil (2026-12-13)

Revisión de la visualización a 320/360/393 px en navegador (Chromium headless,
las ocho vistas + modal de serie + barra de descanso), con texto ampliado al
125 %.

### Corregido

- **Cabeceras sin desbordar**: en sesión el botón «JSON» pasa al cuerpo como
  «Exportar día»; en Planes el acceso al calendario es un botón de icono con
  `aria-label`; los controles de temporada de Análisis se reordenan solos.
- **Fila de serie en pantallas estrechas**: los campos Reps/Kg pasaban a ~34 px
  de ancho; ahora ocupan toda la fila (~103 px a 320 px) y el ✔ conserva 48 px.
- **Barra de descanso**: a 320 px sobresalía por ambos lados y sus botones
  quedaban por debajo de 48 px; ahora se adapta al ancho con controles de 48 px
  y el contenido reserva espacio para que no quede tapado.
- **Modal de serie**: respeta las áreas seguras, se desplaza hasta «Guardar»
  con el teclado abierto y apila Reps/Carga por debajo de 360 px.

### Añadido

- Nombres accesibles en los campos de cada serie (`aria-label` por fila).
- Regresiones en `tests/test_ui_p3.mjs` para la cabecera de sesión, el acceso
  al calendario y las etiquetas de la fila de serie.

## [Unreleased] — Opción D: e1RM visible con etiqueta de fiabilidad (2026-12-06)

Historial y Análisis mostraban "—" en e1RM/récords/resumen mensual para quien
entrena series largas: `buildExposuresFrom` solo admitía confianza `high`
(≤8 reps con RIR entero 0-3), así que las series de 9-15 reps quedaban fuera
pese a que el tonelaje sí sumaba. Diagnóstico reproducible en
`diagnostico/proof_e1rm_confianza.mjs`.

### Corregido

- **Las exposures ya no se limitan a `high`**: entra toda serie con e1RM
  ajustable por RIR (cualquier nº de reps). Sin RIR entero 0-3 (null o abierto
  4+) sigue excluida: no se fabrica e1RM.
- `summarize` expone `reference_confidence`, `best_confidence` y
  `high_confidence_exposures`; `get1RMMonthlySummary` propaga `confidence`.
- **Progreso**: la tabla "Sets Recientes" ya no pinta cabecera huérfana sin
  datos y va envuelta en `.table-scroll` (antes desbordaba 8 columnas); el
  vacío explica la ventana de 30 días.
- **Análisis/Progreso rotulan la fiabilidad** ("alta confianza" vs "estimado ·
  series largas") en e1RM de referencia, récords y resumen mensual; nota de
  intensidad actualizada a "e1RM calculable".

### Verificado

- Suite nueva `tests/test_opcion_d_e1rm.mjs` (D.1-D.4) y `npm run verify`
  verde. Aserción de labels actualizada en `test_analytics_correctness.mjs`.

## [Unreleased] — Calidad adaptable Play / Fase A (2026-12-05)

Implementación de la **Fase A** de los nuevos estándares de calidad adaptable
de Google Play (Tier 3 obligatorio desde abril 2027). Detalle:
[`docs/AUDITORIA-TIER3-PLAY-2026-12.md`](docs/AUDITORIA-TIER3-PLAY-2026-12.md)
y [`docs/FASE-A-BREAKPOINTS-PROPUESTA-2026-12.md`](docs/FASE-A-BREAKPOINTS-PROPUESTA-2026-12.md).

### Añadido

- **Breakpoints adaptables 600/840 px** en `styles.css`: el contenedor pasa de
  `max-width:580px` a 920 px (≥600) y 1100 px (≥840), y `.settings-grid` sube
  de 2 a 3/4 columnas. El breakpoint de 641 px de paddings se mantiene intacto.
- **Home en rejilla 2 columnas** (`nav-tiles`) desde 600 px: las 4 tarjetas de
  navegación se envuelven en `.nav-tiles` (cambio mínimo en `ui.js`). En móvil
  (<600 px) el layout queda exactamente igual que antes.

### Verificado

- `npm run verify` verde: build + ESLint + **41 suites** (sin regresiones).
- Bundle `www/dist/app.js`: +7 B gzip (70 478 → 70 485), sin impacto en el gate.
- Comprobado en navegador: a 375 px `nav-tiles` en `block` (sin cambio) y sin
  desborde; a 900 px rejilla 2×2 (419 px + 419 px) y contenedor a 900 px, sin
  scroll horizontal.

### Pendiente (fases B–D de la auditoría)

- **Fase B:** capturas de plegable (1:1 y 4:3) para la ficha de Play.
- **Fase C:** bump targetSdk 36 → 37 (Android 17) cuando salga (ago 2027).
- **Fase D:** checklist Tier 3 en el QA de dispositivo (rotación/plegado/resize,
  split-screen, teclado externo, ratón).

## [Unreleased] — Auditoría 2026-12 (2026-12-05)

Correcciones de la auditoría de bugs y manejabilidad (`docs/AUDITORIA-2026-12.md`). `npm run verify` verde: 41 suites, incluida la nueva `tests/test_audit_2026_12.mjs` (7 regresiones F-1…F-4).

### Corregido — Integridad de datos (ALTA)

- **F-1:** el timer del debounce de `save()` ya no descarta el cambio si la escritura falla (cuota llena): se recola para el siguiente `flushSave`/`save`, igual que ya hacía `flushSave`.
- **F-2:** `updateSet` y `addSet` respetan el bloqueo de sesión completada (misma guarda que `deleteSet`/`insertSet`/`toggleComplete`, con toast 🔒) — una sesión cerrada ya no puede falsear e1RM, récords ni adherencia.
- **F-3:** la fusión sin conflictos comprueba el guardado y avisa con ⚠️ en lugar de anunciar éxito falso.
- **F-4:** las sesiones importadas sin `modified_at` ya no se estampan con la hora actual: sin timestamp se consideran perdidas en el LWW (gana el lado con timestamp válido), evitando que un backup antiguo pise ediciones recientes "sin conflictos".

### Corregido — Release / CI (bloqueantes)

- **A-1:** `ci.yml` usa `android-actions/setup-android@v4` con packages explícitos (v3 instala el paquete `tools`, eliminado del feed de Android SDK ~sep-2026 → el job `android-build` fallaba siempre) + `concurrency` para builds solapados.
- **A-2:** `pages.yml` habilita GitHub Pages (`configure-pages@v5` con `enablement: true`) para que la política de privacidad deje de dar 404 (Play lo exige en el formulario de seguridad de datos).
- **A-3:** guard Gradle `verifyNoWebSourceLeak` enganchado a `preBuild`: el build falla si `assets/public/js` o `*.map` se filtran (p. ej. tras un `cap sync` manual sin prune).
- **M-1:** `release.yml` acepta tags con prefijo `v` (`v1.1.0` == `1.1.0`).
- **M-2:** el buildType `qa` firmaba con la clave de release cuando existía `keystore.properties` (el comentario prometía una clave de test inexistente). Ahora `qa` firma **siempre** con la clave de debug (sideload); la clave de casa (`~/.keys/android/covaelabs-upload.jks`, alias `strengthapp`, generada 2026-12-05) solo firma `release` (AAB de subida a Play). Convención de casa documentada en la skill `android-signing-casa`.

### Corregido — UX móvil / Pixel 11 Pro (Fase 2 rápida)

- **U-1:** la barra de descanso por fin se oculta (`hidden` era vencido por el `display:flex` de autor): tapaba contenido y toasts en Semana/Sesión/Ejercicio.
- **U-2 (parcial):** la 4ª columna de la fila de serie pasa a `minmax(48px,auto)` — el ✔ recupera diana táctil; mover 🗑/⧉ al modal queda para la fase de simplicidad (S-6).
- **U-3:** el modal de serie añade botón Cancelar y el tap en el margen con cambios sin guardar pide confirmación inline (Seguir editando / Descartar) — antes un toque accidental perdía reps/carga/nota.
- **U-5:** el toast respeta `env(safe-area-inset-bottom)` (fuera de la franja de gestos de Android 16).
- **U-6:** el header sticky respeta `env(safe-area-inset-top)` (no queda bajo la barra de estado ni el hueco de cámara).
- **U-7:** `android:windowSoftInputMode="adjustResize"` en el activity + fuera el `autofocus` del textarea de importación (el teclado ya no tapa los botones).

### Pendiente de la auditoría (fases siguientes)

- Fase 2 restante: **U-8** (durabilidad del descanso: persistir, barra global, wakeLock con recuento de referencias).
- Fase 3: simplicidad **S-1…S-9** (un solo Guardar con RIR opcional, fuera IDs/jerga/inglés de la UI, dianas ≥48 px globales…).
- Fase 4: accesibilidad (**U-4/U-9/U-10/U-15**), **F-5…F-9**, **U-11…U-14**, **M-3/M-5/M-6**.
- QA en dispositivo: lista única en `docs/AUDITORIA-2026-12.md` §6.

## [1.1.0] — En preparación (2026-10-23)

### F0–F8 — Importación, variantes, estadísticas, día, agenda y calendario

- **F1 — Importación tolerante:** semana, backup y día aceptan JSON puro, BOM, fences Markdown y prosa; archivos vacíos, lectores que fallan y modales cerrados no dejan promesas sin capturar.
- **F2 — Identidad de variantes y catálogos v4:** la variante es ejercicio canónico + máquina normalizada; `General`, vacío y `Sin máquina` unifican; `Ad-hoc` pasa a `sin_asignar`; los catálogos personalizados viven en `db.catalogs` y sobreviven a backups.
- **F3 — Alta manual guiada:** se puede elegir un ejercicio/máquina existente o crear uno nuevo; los IDs `custom_*` se reutilizan; se rechazan variantes duplicadas y se puede corregir un “Ad-hoc” sin reescribir sus series.
- **F4 — Estadísticas correctas:** adherencia por claves de sesión, intensidad con referencia histórica `high`, `set_index`, e1RM bruto, etiquetas de variante y `last_30_days` de 30 fechas naturales.
- **F5 — Día exportable/importable:** `payload_type: "session"`, preview con destino/fecha, copia por defecto ante colisión y protección de la semana de origen.
- **F6 — Auto-agenda y fechas editables:** rellena solo `scheduled_date` vacío, respeta fechas existentes, usa `completed_at` para completadas, no programa futuros y permite editar/borrar la fecha desde semana y sesión.
- **F7 — Calendario:** vista mensual de solo lectura con planificado, completado en plan, completado fuera de plan y vencido; navegación por mes, “Hoy”, detalle del día y apertura de la sesión correcta.
- **F8 — Cierre:** 40 suites, build/perf verificados, migración v4 documentada y criterios de release actualizados.

### Añadido

- Analítica de esfuerzo: tonelaje, series duras, RIR medio, adherencia, distribución de intensidad y comparación de temporadas.
- Temporadas con objetivos, cierre y resumen exportable.
- IA on-device opcional (Gemini Nano): sugerencia de carga, canonicalización de ejercicios, recomendaciones, insight y generación de rutina por sesiones, siempre con fallback manual.
- Historial por variante/equipo, récords personales y exportación CSV/JSON.
- Backups automáticos (últimos 5) con fusión, resolución de conflictos y restauración.
- Importación JSON con preview enriquecido: ejercicios por día, series/reps/carga y avisos de equipo desconocido o carga 0, además de validación estricta y descarte avisado de semanas inválidas.
- Temporizador de descanso con presets, pausa, vibración y wake lock; visible ahora también en Semana y Sesión.
- Borrado individual de series con toast "Deshacer" de 6 s y reindexado automático.
- Reapertura de una sesión completada con confirmación, conservando el inicio original.
- Contexto en el modal de serie: plan objetivo, serie anterior o último registro y 1RM.
- Cronómetro de sesión basado en `started_at`, actualizado cada 30 s.
- Confirmaciones, formularios y preview se cierran al tocar el fondo, sin disparar acciones internas.
- 40 suites de tests Node ESM y benchmark de rendimiento.

### Corregido

- El Análisis ya no aparece vacío en instalaciones sin temporada activa: el periodo cae a “Último mes”.
- “Sobrescribir todo” comprueba el guardado y no anuncia una restauración que no ocurrió.
- Cerrar conflictos de fusión conserva la cola y los datos si la escritura falla, permitiendo reintentar.
- El temporizador de descanso se detiene al volver a Inicio o finalizar la sesión, y deja de vibrar fuera del entrenamiento.
- La barra de descanso se pinta en las vistas de Semana y Sesión, no solo dentro del ejercicio.
- La numeración de semanas usa `max(week_number) + 1`: borrar una semana intermedia ya no duplica números.
- Una sesión completada es de solo lectura: el botón de completar ejercicio desaparece y la lógica rechaza cambios.
- El buscador de Planes/Historial vuelve a la primera página al filtrar y conserva la posición del cursor.
- Se puede volver a elegir el mismo archivo de importación o backup tras leerlo o si falla la lectura.
- El selector de RIR distingue "4" histórico de "4+" abierto con botones separados.
- El log de arranque usa `APP_VERSION` en vez del antiguo `v6.7`.
- Se eliminó la carga de `capacitor.js`, que no existía en `www/`; Capacitor inyecta su bridge nativo.
- La IA muestra "Comprobando IA…" mientras arranca, sin afirmar que no está disponible.
- Los CSV incluyen BOM UTF-8 y, si falla el share nativo, se copian al portapapeles con aviso.
- La copia "ambas" de un conflicto usa un UUID válido y el título "(Importada)", estable al reexportar/reimportar.
- Abrir otro modal resuelve como cancelado cualquier `confirm()` pendiente, evitando acciones colgadas.
- Se añadieron `aria-label`/`aria-pressed` a timer, tema, export y checks; el tema se aplica antes del primer pintado (sin FOUC).
- La duración de sesión es obligatoria y valida el rango 1–600 con error inline, sin caer a 45 en silencio.
- La adherencia ya no depende de fechas aproximadas: las sesiones planificadas y completadas se cruzan por sus claves reales.
- La intensidad usa el último e1RM `high` estrictamente anterior a la sesión, no un valor contemporáneo ni el de otra variante.
- El e1RM se muestra bruto, con `set_index` y etiquetas de ejercicio/máquina.
- Importar un día ya no puede modificar la semana de origen sin elegirla explícitamente como destino.
- La auto-agenda ya no mueve fechas buenas ni programa sesiones completadas en el futuro.
- El calendario no mezcla sesiones de semanas distintas que compartan fecha.

### Tamaño y gates

- Bundle actual: **276 464 B min / 70 143 B gzip -9** (baseline F0: 230 771 B / 58 155 B). El presupuesto original de +12 KB min / +4 KB gzip y 62 000 B gzip **no se cumple**.
- Excepción documentada en [`PLAN-COMPLETO-2026-10.md`](PLAN-COMPLETO-2026-10.md) §11: el alcance real (catálogos v4, alta guiada, día, agenda y calendario) añadió ~45,7 KB min / ~12,0 KB gzip. No se recortaron capacidades ni se añadieron dependencias para maquillar la métrica.
- `npm run verify` exit 0 con **40 suites**; `npm run perf` sin regresión > 20 %.
- Migración v3 → v4 con copia previa: ver [`docs/MIGRACION-v4.md`](docs/MIGRACION-v4.md).

### Seguridad

- `android/keystore/` y `android/keystore.properties*` quedan ignorados por git.
- Los source maps generados (`www/dist/*.map`) también se ignoran.
- El trabajo de septiembre queda versionado en commits reproducibles.

### Pendiente antes de publicar

- Generar la upload key de producción y configurar `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` y `KEY_PASSWORD` (T-02). No se han inventado credenciales.
- Validación manual en dispositivo físico: importación de archivos/Drive, portapapeles, teclado, calendario a 320 px, TalkBack, tema claro y migración v4 con datos reales.
- Aceptar o revisar la excepción de bundle (276 464 B min / 70 143 B gzip -9). No se declara cumplido el gate original de 62 000 B gzip.
- Completar la UX core pendiente T-32/T-34/T-36/T-37/T-41 y el tag `v1.1.1` si se mantiene ese alcance.
- Sustituir las capturas demo por capturas reales del APK.

## [1.0.0] — Base anterior

- Primera versión funcional: semanas, sesiones, ejercicios, series, RIR/RPE, 1RM Epley, historial y backups.

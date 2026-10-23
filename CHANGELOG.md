# Changelog

Todas las fechas en formato ISO (`YYYY-MM-DD`).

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

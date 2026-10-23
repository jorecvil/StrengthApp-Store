# Changelog

Todas las fechas en formato ISO (`YYYY-MM-DD`).

## [1.1.0] — En preparación (2026-10-22)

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
- 30 suites de tests Node ESM y benchmark de rendimiento.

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

### Seguridad

- `android/keystore/` y `android/keystore.properties*` quedan ignorados por git.
- Los source maps generados (`www/dist/*.map`) también se ignoran.
- El trabajo de septiembre queda versionado en commits reproducibles.

### Pendiente antes de publicar

- Generar la upload key de producción y configurar `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` y `KEY_PASSWORD`.
- Validación manual en dispositivo físico (incluida la IA con y sin Gemini Nano, el bridge de Capacitor, TalkBack y el tema claro).
- Completar la UX core T-30…T-41 y el tag `v1.1.1`.
- Sustituir las capturas demo por capturas reales del APK.

## [1.0.0] — Base anterior

- Primera versión funcional: semanas, sesiones, ejercicios, series, RIR/RPE, 1RM Epley, historial y backups.

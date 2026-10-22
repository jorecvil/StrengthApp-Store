# Changelog

Todas las fechas en formato ISO (`YYYY-MM-DD`).

## [1.1.0] — En preparación (2026-10-22)

### Añadido

- Analítica de esfuerzo: tonelaje, series duras, RIR medio, adherencia, distribución de intensidad y comparación de temporadas.
- Temporadas con objetivos, cierre y resumen exportable.
- IA on-device opcional (Gemini Nano): sugerencia de carga, canonicalización de ejercicios, recomendaciones, insight y generación de rutina por sesiones, siempre con fallback manual.
- Historial por variante/equipo, récords personales y exportación CSV/JSON.
- Backups automáticos (últimos 5) con fusión, resolución de conflictos y restauración.
- Importación JSON con preview, validación estricta y descarte avisado de semanas inválidas.
- Temporizador de descanso con presets, pausa, vibración y wake lock; visible ahora también en Semana y Sesión.
- 19 suites de tests Node ESM y benchmark de rendimiento.

### Corregido

- El Análisis ya no aparece vacío en instalaciones sin temporada activa: el periodo cae a “Último mes”.
- “Sobrescribir todo” comprueba el guardado y no anuncia una restauración que no ocurrió.
- Cerrar conflictos de fusión conserva la cola y los datos si la escritura falla, permitiendo reintentar.
- El temporizador de descanso se detiene al volver a Inicio o finalizar la sesión, y deja de vibrar fuera del entrenamiento.
- La barra de descanso se pinta en las vistas de Semana y Sesión, no solo dentro del ejercicio.

### Seguridad

- `android/keystore/` y `android/keystore.properties*` quedan ignorados por git.
- Los source maps generados (`www/dist/*.map`) también se ignoran.
- El trabajo de septiembre queda versionado en commits reproducibles.

### Pendiente antes de publicar

- Generar la upload key de producción y configurar `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` y `KEY_PASSWORD`.
- Validación manual en dispositivo físico (incluida la IA con y sin Gemini Nano).
- Sustituir las capturas demo por capturas reales del APK.

## [1.0.0] — Base anterior

- Primera versión funcional: semanas, sesiones, ejercicios, series, RIR/RPE, 1RM Epley, historial y backups.

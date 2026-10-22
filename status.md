# STATUS — StrengthApp-Store

**Fecha:** 2026-10-22 · **Versión:** 1.1.0 (`versionCode 10100`) · **Rama:** `master` · **HEAD:** `95761f5`
**Estado:** CÓDIGO COMPLETO Y VERIFICADO · **PENDIENTE DE FIRMA REAL Y COMMIT** · **NO PUBLICAR AÚN**

> Detalle completo de bugs, usabilidad y backlog: [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md).
> Plan de ejecución por fases, con tareas, tests y gates: [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md) (**planificado, no iniciado**).
> Este documento es el resumen operativo; la auditoría es la referencia técnica.

---

## 1. Estado actual (verificado 2026-10-22)

| Comprobación | Resultado |
|---|---|
| `npm run verify` | ✅ exit 0 — build + ESLint + **17 suites** |
| `npm run perf` | ✅ render 0,47 ms · save 1,59 ms · analytics 0,15 ms (dentro de umbral) |
| Bundle web | ✅ `www/dist/app.js` 220 495 B min / **55 573 B gzip** |
| Código fuente | ✅ 17 módulos ES, 6 646 líneas en `www/js/` |
| Tests | ✅ 17 suites, 2 117 líneas (Node ESM, sin framework) |
| Build Android | ⚠️ No re-ejecutado en WSL2 ARM64; último AAB/APK verificado el 26-sep |
| Firma de producción | ❌ Sigue usando credenciales de ejemplo (`Caf12345!`) |
| Repositorio | ❌ Árbol sucio: 44 ficheros rastreados modificados + 26 sin rastrear |

### Bloqueos antes de publicar

1. **Firma real.** Generar upload key propia y configurar `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` y `KEY_PASSWORD` en GitHub Secrets. El keystore actual es de ejemplo; perder la clave definitiva impide actualizar la app.
2. **Material de firma de prueba sin ignorar.** `android/keystore/strengthapp-test.jks` y `android/keystore.properties.test` están sin rastrear y **no** cubiertos por `.gitignore`. Añadir `android/keystore/` y `android/keystore.properties*` antes de cualquier `git add -A`.
3. **Commitear el trabajo de septiembre.** Las fases A–E y la analítica/temporadas están en el árbol de trabajo, no en `master`. Sin commit, el release no es reproducible.
4. **Bugs P1.** Análisis vacío sin temporada activa y falsos positivos de restauración/fusión (ver §4).

---

## 2. Revisión de código de septiembre (fases A–E) — completada

Plan de 5 fases para cerrar bugs y rendimiento antes de publicar, sin reescritura arquitectónica:

| Fase | Contenido | Verificación |
|---|---|---|
| **A — Empaquetado/CI** | `SOURCEMAP=0` en release, `scripts/prune-android-assets.js` (fuera `www/js` y `.map` del APK), verificación de assets en CI/release, `.at()` eliminado (target es2020) | `./gradlew lintRelease` ✅ |
| **B — Integridad de datos** | merge desde `getDb()`, backup previo en `restore`, rollback del import, `discardImport`, guard `__proto__`, `flushSave` recola si falla, `flushBackup({sync})` | `test_data_integrity.mjs` 11/11 |
| **C — UI** | `addSet` con reps/load `null`, contador `totalSets`, repintado tras "último válido", parche de fila, búsqueda antes de paginar, `toggleTheme` repinta | `test_ui_fixes.mjs` 7/7 |
| **D — Errores silenciosos** | `unhandledrejection` + arranque con reintento, spinner de IA con `try/catch`, listener de IA sin duplicar, aviso de guardado throttled, timeout de `canonicalize` | `test_silent_errors.mjs` 7/7 |
| **E — Rendimiento** | min/max del gráfico una vez, caché de analítica, tarjetas sin copias, `normalizeEquipmentCsv` con `Map`, transiciones concretas, `docs/PERF.md` | `test_perf_fixes.mjs` 6/6 |

APK release: **2 799 764 B → 2 611 670 B** (−188 KB / −6,7 %) al excluir sourcemaps y `www/js` del paquete (0 ficheros `.map` y 0 en `assets/public/js/`, verificado con `unzip -l`).

Descartes documentados en `docs/PERF.md`: E.2 (`comparableRir`), E.6 (`TextEncoder`). **B.8** (fusión a nivel de serie en `merge.js`) sigue diferido a post-lanzamiento.

---

## 3. Funcionalidad entregada

- Semanas → sesiones → ejercicios → series con plan vs. real (reps/kg), RIR/RPE y semántica "4+" abierta.
- 1RM Epley + e1RM ajustado por RIR; récords, historial por variante, resumen mensual y gráficas.
- Análisis de esfuerzo con periodos, temporadas, tonelaje, adherencia, distribución de intensidad y RIR comparable.
- Backups automáticos (últimos 5), restauración, fusión con resolución de conflictos y exportación JSON/CSV.
- Importación JSON con preview y validación estricta; prompt estándar para LLMs externos.
- IA on-device opcional (Gemini Nano, `@capacitor/local-llm`): F1 sugerencia de carga, F2 canonicalizador, F3 recomendaciones, F4 insight, F5 rutina por sesiones. Fallback manual siempre disponible.
- Temporizador de descanso con presets, pausa, vibración y wake lock.
- Tema claro/oscuro, diseño "Clean Native Athletics" y soporte de área segura Android.

---

## 4. Hallazgos abiertos (resumen)

| Severidad | Hallazgo | Dónde |
|---|---|---|
| **P0** | Keystore de prueba sin ignorar | `android/keystore/`, `.gitignore` |
| **P0** | Firma de producción pendiente | `status.md` §1, `docs/RELEASE.md` |
| **P1** | Análisis vacío si no hay temporada activa | `data.js:25`, `analytics.js:166-174` |
| **P1** | "Sobrescribir todo" ignora fallo de guardado | `actions.js:982` |
| **P1** | Fusión de backup ignora fallo de guardado | `actions.js:1048` |
| **P2** | Números de semana duplicados tras borrar | `logic.js:32`, `actions.js:424` |
| **P2** | Temporizador sigue vivo fuera del ejercicio | `actions.js:783/819`, `ui.js:684` |
| **P2** | Sesión completada permite cambiar estado de ejercicios | `ui.js:679` |
| **P2** | Búsqueda no resetea página y salta el cursor al final | `ui.js:389-404` |
| **P2** | No se puede reelegir el mismo archivo de importación | `actions.js:863-910` |
| **P3** | 12 hallazgos menores (RIR 4, versión v6.7, `capacitor.js` 404, CSV sin BOM, accesibilidad, FOUC…) | ver auditoría §3 |
| **UX** | 28 mejoras propuestas (borrar serie/undo, reabrir sesión, timer configurable, editar semana, export completo, accesibilidad…) | ver auditoría §4 |

Los detalles, reproducción y fix propuesto de cada uno están en [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md).
La secuencia de ejecución, estimaciones y criterios de aceptación están en [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md).

---

## 5. Identidad y artefactos

- **appId:** `com.strength.app` · **appName:** "Strength Tracker"
- **versionCode:** 10100 · **versionName:** 1.1.0 · **targetSdk/compileSdk:** 36 · **minSdk:** 28 (Gemini Nano)
- Ambos derivan de `package.json`; ver `docs/RELEASE.md`.
- Permisos: solo `INTERNET` (sin transmisión de datos de usuario).
- **APK/AAB de referencia:** `~/Descargas/revision.apk` (2,61 MB) y `revision.aab` (2,58 MB), 26-sep-2026.
- **Builds nuevos:** `android/app/build/outputs/apk/…` y `…/bundle/release/app-release.aab`.
- Los artefactos citados en versiones antiguas de este documento (`dist/app-release.aab`, `keystore/strengthapp-release.jks`) **no existen en la raíz**; las rutas reales están en `android/` y `~/Descargas/`.

### Firma

`android/keystore.properties` (gitignored) apunta al keystore. Fallback: si no existe, `bundleRelease` se firma con debug (válido para probar, **no** para Play).

> **⚠️ Acción obligatoria antes de publicar:** el keystore actual usa credenciales de ejemplo (`Caf12345!`). Genera tu propia clave, guárdala fuera del repositorio y configura los secrets. Play App Signing permite recuperar una upload key, pero no la clave de firma de la app si se pierde.

---

## 6. Checklist pendiente (solo Play Console)

1. Crear cuenta de desarrollador (25 USD único).
2. Crear app → rellenar ficha con `play-assets/STORE-LISTING.md`.
3. Subir el AAB firmado con la clave de producción.
4. Cuestionario de clasificación de contenido (esperado: 3+).
5. Declaración de datos: **no recopila datos**.
6. Enlazar política de privacidad pública (`docs/privacy.md` / `play-assets/PRIVACY.md`).
7. Sustituir capturas demo por capturas reales del APK debug.

---

## 7. QA manual recomendado

1. Instalación limpia (sin temporadas) → registrar sesión → abrir **Análisis**: debe mostrar datos (hoy falla, P1-1).
2. Importar una semana JSON y comprobar preview + render en Semana.
3. Crear semana vacía, añadir sesión y ejercicio; editar título/fecha/objetivo.
4. Registrar series con RIR 0–4 y 4+; comprobar badges, 1RM y récords.
5. Guardar una serie → navegar a otra vista: el temporizador no debe vibrar de forma invisible (hoy falla, P2-2).
6. Finalizar sesión → ver reporte; intentar editar un ejercicio completado (hoy `toggleComplete` sigue activo, P2-3).
7. Backups → fusionar con conflictos y restaurar; probar restore con cuota llena (P1-2/P1-3).
8. Exportar CSV y abrirlo en Excel con acentos (P3, sin BOM).
9. IA: sin soporte → fallback limpio; con soporte → F1–F3 en modo avión.

---

## 8. Veredicto

**El código está completo y verificado; el release no.** La app funciona y el quality gate pasa, pero antes de subir a Play hay que: (a) resolver firma y material de test, (b) corregir los 3 P1, (c) commitear el trabajo pendiente y (d) actualizar los conteos de tests en la documentación.

Una vez cerrados esos puntos, la publicación es cuestión de completar la ficha de Play Console y las capturas reales.

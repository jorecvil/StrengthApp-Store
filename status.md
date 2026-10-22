# STATUS — StrengthApp-Store

**Fecha:** 2026-10-22 · **Versión:** 1.1.0 (`versionCode 10100`) · **Rama:** `master` · **HEAD:** `9b3d7a2`
**Estado:** H1 EJECUTADO (T-01, T-03…T-07) · **PENDIENTE:** FIRMA REAL (T-02) + QA EN DISPOSITIVO · **NO PUBLICAR AÚN**

> Detalle completo de bugs, usabilidad y backlog: [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md).
> Plan de ejecución por fases, con tareas, tests y gates: [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md) (**H1 ejecutado; T-02 pendiente de credenciales**).
> Este documento es el resumen operativo; la auditoría es la referencia técnica.

---

## 1. Estado actual (verificado 2026-10-22)

| Comprobación | Resultado |
|---|---|
| `npm run verify` | ✅ exit 0 — build + ESLint + **19 suites** |
| `npm run perf` | ✅ render 0,47 ms · save 1,70 ms · analytics 0,16 ms (dentro de umbral) |
| Bundle web | ✅ `www/dist/app.js` 221 036 B min / **55 718 B gzip** |
| Código fuente | ✅ 17 módulos ES |
| Tests | ✅ 19 suites, 2 413 líneas (Node ESM, sin framework) |
| Build Android | ⚠️ No re-ejecutado en WSL2 ARM64; último AAB/APK verificado el 26-sep |
| Firma de producción | ❌ Sigue usando credenciales de ejemplo (`Caf12345!`) |
| Repositorio | ✅ Limpio; trabajo de septiembre versionado en 3 commits + 5 de H1 |
| Correcciones H1 | ✅ P1-1, P1-2, P1-3, P2-2 y P0-1 cerrados con tests |

### Bloqueos antes de publicar

1. **Firma real (T-02).** Generar upload key propia y configurar `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` y `KEY_PASSWORD` en GitHub Secrets. El keystore actual es de ejemplo; perder la clave definitiva impide actualizar la app.
2. **QA en dispositivo físico.** Validar timer, análisis, importación y, sobre todo, IA con y sin Gemini Nano.
3. **Retirar la transcripción con credenciales.** `LLM/session-strenght.md` (versionado) contiene la contraseña de ejemplo en claro. Al rotar la clave deja de ser válida, pero conviene sacar el archivo del repositorio (T-73) y revisar el historial.
4. **Play Console.** Ficha, clasificación, privacidad y capturas reales.

---

## 2. Revisión de código de septiembre (fases A–E) — completada

Plan de 5 fases para cerrar bugs y rendimiento antes de publicar, sin reescritura arquitectónica:

| Fase | Contenido | Verificación |
|---|---|---|
| **A — Empaquetado/CI** | `SOURCEMAP=0` en release, `scripts/prune-android-assets.js` (fuera `www/js` y `.map` del APK), verificación de assets en CI/release, `.at()` eliminado (target es2020) | `./gradlew lintRelease` ✅ |
| **B — Integridad de datos** | merge desde `getDb()`, backup previo en `restore`, rollback del import, `discardImport`, guard `__proto__`, `flushSave` recola si falla, `flushBackup({sync})`; **H1:** restore-replace y cierre de conflictos comprueban el guardado | `test_data_integrity.mjs` 13/13 |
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

## 4. Hallazgos (estado tras H1)

| Severidad | Hallazgo | Dónde | Estado |
|---|---|---|---|
| **P0** | Keystore de prueba sin ignorar | `android/keystore/`, `.gitignore` | ✅ T-01 |
| **P0** | Firma de producción pendiente | `status.md` §1, `docs/RELEASE.md` | ⏳ T-02 (requiere clave) |
| **P1** | Análisis vacío si no hay temporada activa | `data.js:25`, `analytics.js:166-174` | ✅ T-04 |
| **P1** | "Sobrescribir todo" ignora fallo de guardado | `actions.js:982` | ✅ T-05 |
| **P1** | Fusión de backup ignora fallo de guardado | `actions.js:1048` | ✅ T-06 |
| **P2** | Temporizador sigue vivo fuera del ejercicio | `actions.js:783/819`, `ui.js:684` | ✅ T-07 |
| **P2** | Números de semana duplicados tras borrar | `logic.js:32`, `actions.js:424` | ⏳ T-10 (H2) |
| **P2** | Sesión completada permite cambiar estado de ejercicios | `ui.js:679` | ⏳ T-11 (H2) |
| **P2** | Búsqueda no resetea página y salta el cursor al final | `ui.js:389-404` | ⏳ T-12 (H2) |
| **P2** | No se puede reelegir el mismo archivo de importación | `actions.js:863-910` | ⏳ T-13 (H2) |
| **P3** | 12 hallazgos menores (RIR 4, versión v6.7, `capacitor.js` 404, CSV sin BOM, accesibilidad, FOUC…) | ver auditoría §3 | ⏳ H2 |
| **UX** | 28 mejoras propuestas (borrar serie/undo, reabrir sesión, timer configurable, editar semana, export completo, accesibilidad…) | ver auditoría §4 | ⏳ H2/H3 |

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

1. Instalación limpia (sin temporadas) → registrar sesión → abrir **Análisis**: debe mostrar datos del último mes (**corregido en H1**, verificar).
2. Importar una semana JSON y comprobar preview + render en Semana.
3. Crear semana vacía, añadir sesión y ejercicio; editar título/fecha/objetivo.
4. Registrar series con RIR 0–4 y 4+; comprobar badges, 1RM y récords.
5. Guardar una serie → navegar a Semana/Sesión/Inicio: el temporizador debe verse o detenerse, nunca vibrar invisible (**corregido en H1**, verificar).
6. Finalizar sesión → ver reporte; intentar editar un ejercicio completado (`toggleComplete` sigue activo hasta T-11, H2).
7. Backups → fusionar con conflictos y restaurar; probar restore con cuota llena (**corregido en H1**, verificar).
8. Exportar CSV y abrirlo en Excel con acentos (P3, sin BOM; H2).
9. IA: sin soporte → fallback limpio; con soporte → F1–F3 en modo avión.

---

## 8. Veredicto

**H1 cerrado: los bloqueos de código y de repositorio están resueltos.** Queda únicamente la firma real (T-02), que necesita la clave y los secrets del propietario, más la QA en dispositivo. Los P2 restantes y las mejoras UX están planificados en H2/H3.

Con T-02 y la QA manual cerrados, el AAB es publicable; después basta completar la ficha de Play Console y las capturas reales.

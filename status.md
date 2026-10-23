# STATUS — StrengthApp-Store

**Fecha:** 2026-10-23 · **Versión:** 1.1.0 (`versionCode 10100`) · **Rama:** `master` · **HEAD de código:** `7f9e5cc`
**Estado:** H1 + BUGS H2 P2/P3 + UX T-30/T-31/T-33/T-35/T-38 EJECUTADOS · **PENDIENTE:** FIRMA REAL (T-02) + QA EN DISPOSITIVO + UX T-32/T-34/T-36/T-37/T-41 · **NO PUBLICAR AÚN**

> Detalle completo de bugs, usabilidad y backlog: [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md).
> Plan de ejecución por fases, con tareas, tests y gates: [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md) (**H1, bugs H2 P2/P3 y T-30/T-31/T-33/T-35/T-38 ejecutados; T-02 pendiente de credenciales; UX T-32/T-34/T-36/T-37/T-41 por hacer**).
> Este documento es el resumen operativo; la auditoría es la referencia técnica.

---

## 1. Estado actual (verificado 2026-10-22)

| Comprobación | Resultado |
|---|---|
| `npm run verify` | ✅ exit 0 — build + ESLint + **30 suites** |
| `npm run perf` | ✅ render 0,35 ms · save 1,21 ms · analytics 0,12 ms (dentro de umbral) |
| Bundle web | ✅ `www/dist/app.js` 230 771 B min / **58 155 B gzip** |
| Código fuente | ✅ 17 módulos ES, 6 979 líneas |
| Tests | ✅ 30 suites, 3 476 líneas (Node ESM, sin framework) |
| Build Android | ⚠️ No re-ejecutado en WSL2 ARM64; último AAB/APK verificado el 26-sep |
| Firma de producción | ❌ Sigue usando credenciales de ejemplo (`Caf12345!`) |
| Repositorio | ✅ Limpio; trabajo de septiembre + H1 + H2 P2/P3 versionado en commits coherentes |
| Correcciones H1 | ✅ P1-1, P1-2, P1-3, P2-2 y P0-1 cerrados con tests |
| Correcciones H2 P2/P3 | ✅ P2-1, P2-3…P2-5 y 11/12 P3 (T-14…T-24) en código con tests; P3-5 pasa a H3/T-51 y T-16/T-21/T-22 requieren QA manual |
| UX core H2 | ✅ T-30 (borrar serie + deshacer), T-31 (reabrir), T-33 (contexto en modal), T-35 (cronómetro) y T-38 (cerrar tocando fuera); T-32/T-34/T-36/T-37/T-41 pendientes |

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
| **B — Integridad de datos** | merge desde `getDb()`, backup previo en `restore`, rollback del import, `discardImport`, guard `__proto__`, `flushSave` recola si falla, `flushBackup({sync})`; **H1:** restore-replace y cierre de conflictos comprueban el guardado; **H2:** copia de conflicto con UUID estable | `test_data_integrity.mjs` 14/14 |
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
| **P2** | Números de semana duplicados tras borrar | `logic.js:32`, `actions.js:424` | ✅ T-10 |
| **P2** | Sesión completada permite cambiar estado de ejercicios | `ui.js:679` | ✅ T-11 |
| **P2** | Búsqueda no resetea página y salta el cursor al final | `ui.js:389-404` | ✅ T-12 |
| **P2** | No se puede reelegir el mismo archivo de importación | `actions.js:863-910` | ✅ T-13 |
| **P3** | 12 hallazgos menores (RIR 4, versión v6.7, `capacitor.js` 404, CSV sin BOM, accesibilidad, FOUC…) | ver auditoría §3 | ✅ 11/12 con T-14…T-24; P3-5 (reporte in-app) queda en H3/T-51; QA manual de T-16/T-21/T-22 pendiente |
| **UX** | 28 mejoras propuestas (borrar serie/undo, reabrir sesión, timer configurable, editar semana, export completo, accesibilidad…) | ver auditoría §4 | ✅ T-30/T-31/T-33/T-35/T-38; ⏳ T-32/T-34/T-36/T-37/T-41 (H2) / H3 |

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
6. Finalizar sesión → ver reporte; comprobar que la sesión queda de solo lectura y que el botón de completar ejercicio desaparece (**T-11**).
7. Backups → fusionar con conflictos y restaurar; probar restore con cuota llena (**corregido en H1**, verificar). Al elegir "ambas", la copia debe conservar un UUID válido y el título "(Importada)" tras exportar/reimportar (**T-19**).
8. Exportar CSV y abrirlo en Excel con acentos: debe conservar tildes por el BOM; en Android, si falla el share, comprobar el aviso y el portapapeles (**T-18**).
9. IA: al arrancar debe mostrarse "Comprobando IA…" y luego disponible/no disponible sin parpadeo; sin soporte → fallback limpio; con soporte → F1–F3 en modo avión (**T-17**).
10. Importar el mismo archivo dos veces seguidas y comprobar que el preview se abre en ambas (**T-13**); revisar la lista de ejercicios y los avisos de equipo/carga 0 (**T-23**).
11. Cambiar a tema claro, recargar y verificar que no hay flash oscuro (**T-22**); recorrer timer, tema, export y series con TalkBack (**T-21**).
12. En una sesión en curso, borrar una serie y pulsar "Deshacer" en el toast antes de 6 s; comprobar que vuelve a su posición, que la numeración queda correlativa y que el borrado no aparece en una sesión completada (**T-30**).
13. Finalizar una sesión, pulsar "Reabrir sesión", cancelar y repetir aceptando; comprobar que vuelve a "en curso", que `completed_at` desaparece y que se puede editar de nuevo (**T-31**).
14. Abrir el modal de una serie posterior a la primera y comprobar que muestra el plan, la serie anterior y el 1RM sin tener que cerrar la tabla (**T-33**).
15. En una sesión en curso, verificar que aparece "Tiempo: N min" y que avanza tras 30 s y al volver del segundo plano (**T-35**).
16. Abrir un confirm, un formulario y el preview; tocar el fondo para cerrarlos y repetir tocando dentro del contenido para comprobar que no se cierran (**T-38**).

---

## 8. Veredicto

**H1, los bugs P2/P3 de H2 y cinco mejoras UX core están cerrados en código y tests.** El único bloqueo de release sigue siendo la firma real (T-02), que necesita la clave y los secrets del propietario, más la QA en dispositivo. Para cerrar el hito H2 completo quedan T-32/T-34/T-36/T-37/T-41, la verificación manual de T-16/T-21/T-22 y el tag `v1.1.1`.

Con T-02 y la QA manual cerrados, el AAB es publicable; después basta completar la ficha de Play Console y las capturas reales.

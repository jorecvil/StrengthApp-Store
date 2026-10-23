# STATUS — StrengthApp-Store

**Fecha:** 2026-10-23 · **Versión:** 1.1.0 (`versionCode 10100`) · **Rama:** `master` · **Últimos commits de código:** F1 `47af47a` … F7 `44745f1` + cierre documental F8
**Estado:** F0–F7 implementadas y verificadas. F8 (verify, perf, documentación y notas de migración) cerrado en documentación. **2026-12-05:** auditoría de bugs/manejabilidad — fases 1 y 2 aplicadas y verificadas (F-1…F-4 integridad de datos, A-1…A-3 + M-1 release/CI, U-1…U-7 UX Pixel; verify verde con 41 suites). Fases 3-4 y QA en dispositivo pendientes. **PENDIENTE:** firma real (T-02), QA manual Android, aceptación de la excepción de bundle y UX T-32/T-34/T-36/T-37/T-41. **NO PUBLICAR AÚN.**

> Detalle técnico: [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md).
> Plan completo y gates: [`PLAN-COMPLETO-2026-10.md`](PLAN-COMPLETO-2026-10.md).
> Ejecución H1/H2/F0–F8: [`PLAN-IMPLEMENTACION-2026-10.md`](PLAN-IMPLEMENTACION-2026-10.md).
> Migración v4: [`docs/MIGRACION-v4.md`](docs/MIGRACION-v4.md).

---

## 1. Estado actual (verificado 2026-10-23)

| Comprobación | Resultado |
|---|---|
| `npm run verify` | ✅ exit 0 — build + ESLint + **40 suites** |
| `npm run perf` | ✅ render 0,37 ms · save 1,19 ms · analytics.observations 0,26 ms (última ejecución; sin regresión > 20 %) |
| Bundle web | ⚠️ `www/dist/app.js` **276 464 B min / 70 143 B gzip -9**; excepción documentada, no cumple el gate original |
| Código fuente | ✅ 20 módulos ES, 8 895 líneas |
| Tests | ✅ 40 suites, 5 430 líneas (Node ESM, sin framework) |
| Migración v4 | ✅ probada con fixture v3 + copia previa; falta validación con backup real en dispositivo |
| Build Android | ✅ APK debug y AAB release generados el 2026-10-23 (JDK 21, Android SDK 36) |
| Firma | ✅ Upload key local generada (`~/.config/strengthapp/`) y AAB firmado; ⏳ secrets de GitHub pendientes |
| Repositorio | ✅ Limpio; keystore y `android/keystore.properties` ignorados por Git |

### Bloqueos antes de publicar

1. **Firma y secretos.** La upload key local y el AAB ya están listos. Falta configurar `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` y `KEY_PASSWORD` en GitHub Secrets si se usa el workflow; para subir manualmente no hace falta.
2. **GitHub Pages.** La política de privacidad devuelve 404. Activar Pages con origen “GitHub Actions” y ejecutar `pages.yml` antes de enviar la ficha.
3. **QA manual Android.** Archivos desde Descargas/Drive, portapapeles, teclado, calendario a 320 px, TalkBack, tema claro, IA con/sin Gemini Nano y migración v4 con datos reales.
4. **Bundle.** El presupuesto original (62 000 B gzip) no se cumple. Hay que aceptar la excepción o abrir una fase de reducción; ver §5.
5. **Retirar la transcripción con credenciales.** `LLM/session-strenght.md` contiene la contraseña de ejemplo en claro. Rotar la clave y sacar el archivo del repositorio (T-73).
6. **Play Console.** Ficha, clasificación, data safety, testers y capturas reales.

---

## 2. Entregado (F0–F8)

| Fase | Commit | Resultado |
|---|---|---|
| **F0** Baseline | `7b2f8c0` | 30 suites verdes, perf y bundle de referencia |
| **F1** Importación robusta | `47af47a` | Parser tolerante (BOM/fences/prosa), archivos/portapapeles y backups vacíos seguros |
| **F2** Variantes y catálogos | `f073d94` | Identidad ejercicio + máquina, `db.catalogs`, schema v4 aditivo, remapeo de temporadas |
| **F3** Alta manual | `2ad957c` | Selector de catálogo, creación de ejercicio/máquina, IDs `custom_*`, corrección de Ad-hoc |
| **F4** Estadísticas | `6845112` | Adherencia por claves, intensidad histórica, `set_index`, e1RM bruto, etiquetas, `last_30_days` |
| **F5** Día/sesión | `481b628` | Export/import de día, preview con destino/fecha, copia ante colisión, origen protegido |
| **F6** Agenda | `3b541a8` | Auto-agenda local, solo huecos, fechas inline editables/borrables, idempotencia |
| **F7** Calendario | `44745f1` | Mes de solo lectura: planificado, completado en plan, fuera de plan, vencido, navegación y detalle |
| **F8** Cierre | commit de docs | Verify/perf, 40 suites, release notes, migración v4, excepción de bundle y QA pendiente documentados |

### Funcionalidad acumulada

- Semanas → sesiones → ejercicios → series con plan vs. real, RIR/RPE y semántica “4+” abierta.
- 1RM Epley + e1RM ajustado por RIR; récords, historial por variante, resumen mensual y gráficas.
- Analítica con periodos, temporadas, tonelaje, adherencia, distribución de intensidad y RIR comparable.
- Backups automáticos (últimos 5), restauración, fusión con conflictos y exportación JSON/CSV.
- Importación JSON con preview enriquecido y validación estricta; semana, día y backup tolerantes.
- Catálogos personalizados persistentes y alta manual guiada, sin “Ad-hoc” por defecto.
- Exportación/importación de un día sin tocar la semana de origen.
- Auto-agenda con preview, edición inline y borrado de fechas.
- Calendario mensual planificado vs. completado.
- IA on-device opcional (Gemini Nano) con fallback manual.
- Temporizador de descanso, tema claro/oscuro y soporte de área segura Android.

---

## 3. Datos y migración v4

- `schema_version` 3 → 4; solo añade `catalogs` (`exercises`, `machines`) y normaliza claves.
- Antes de persistir v4 se guarda `<STORE_KEY>__pre_v4`; si falla, la migración se cancela.
- No se borran semanas, sesiones, ejercicios, series ni temporadas.
- Backup v3 importa con catálogos vacíos; backup v4 conserva catálogos.
- `General`, vacío y `Sin máquina` unifican; `Ad-hoc` → `sin_asignar`; dos máquinas distintas no comparten récord.
- Cambiar la máquina de un ejercicio cambia su variante estadística, pero no reescribe las series.
- Detalle operativo y rollback: [`docs/MIGRACION-v4.md`](docs/MIGRACION-v4.md).

**Limitación:** la migración está probada con un fixture v3 que reproduce la estructura real y con backups v3/v4 sintéticos. No hay un backup real del propietario en el repositorio por privacidad; la prueba con datos reales queda en QA Android.

---

## 4. Hallazgos históricos

| Severidad | Hallazgo | Estado |
|---|---|---|
| **P0** | Keystore de prueba sin ignorar | ✅ T-01 |
| **P0** | Firma de producción pendiente | ⏳ T-02 (requiere clave) |
| **P1** | Análisis vacío sin temporada | ✅ T-04 |
| **P1** | Restore “replace” falso éxito | ✅ T-05 |
| **P1** | Fusión con fallo de guardado | ✅ T-06 |
| **P2** | Temporizador fuera de vista | ✅ T-07 |
| **P2** | Numeración de semanas | ✅ T-10 |
| **P2** | Sesión completada editable | ✅ T-11 |
| **P2** | Búsqueda/paginación/cursor | ✅ T-12 |
| **P2** | Reelegir mismo archivo | ✅ T-13 |
| **P3** | 11/12 cerrados; P3-5 (reporte in-app) diferido a H3/T-51; T-16/T-21/T-22 con QA manual pendiente | ✅/⏳ |
| **UX** | T-30/T-31/T-33/T-35/T-38 cerrados; T-32/T-34/T-36/T-37/T-41 pendientes | ✅/⏳ |

Los detalles y reproducción están en [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md).

---

## 5. Bundle: excepción documentada

| Métrica | Baseline F0 | Presupuesto | Actual | Desviación |
|---|---:|---:|---:|---:|
| Minificado | 230 771 B | ≤ 242 771 B (+12 KB) | **276 464 B** | **+33 693 B** sobre el límite |
| Gzip -9 | 58 037 B (plan: 58 155 B) | ≤ 62 000 B / +4 KB | **70 143 B** | **+8 143 B** sobre 62 000 B |
| Incremento | — | ≤ 12 KB min / ≤ 4 KB gzip | **+45 693 B / +11 988 B** | **+33 693 B / +7 988 B** |

Se probaron sin éxito suficientes optimizaciones seguras de build (`legalComments`, `charset`, `drop: ['console']`): la mejor combinación ahorra ~2,5 KB min / ~0,8 KB gzip y elimina diagnósticos de producción. No se recortaron capacidades ni se añadieron dependencias para maquillar la métrica.

**Motivo:** el alcance real incluye catálogos v4, alta guiada, día/sesión, agenda y calendario, y sumó ~45,7 KB min. El presupuesto original subestimó ese alcance. La excepción debe aceptarse explícitamente o abrirse una fase de reducción (partir `ui.js`/catálogo, carga diferida) antes de release.

---

## 6. QA

### Automática

- `npm run verify` exit 0; 40 suites.
- `npm run perf` dentro de umbrales.
- `npm test` encadena 40 invocaciones, una por suite, con varios escenarios internos.
- Importación semana/día/backup con BOM/fences/prosa, archivos vacíos y fallos de lector.
- Variantes, catálogos, migración, backups v3/v4 y claves reservadas.
- Adherencia, intensidad histórica, `set_index`, e1RM bruto y `last_30_days`.
- Export/import de día, colisión, origen intacto.
- Agenda con 3/5 sesiones, fechas existentes, idempotencia, edición/borrado y desactivación.
- Calendario: planificado, completado, fuera de plan, vencido, cruce de mes, sin mutación.

### Manual pendiente (Android)

1. Selector de archivos desde Descargas y Drive; archivo vacío/enorme; cerrar modal durante la carga.
2. Portapapeles con botón y long-press; teclado que no tape el textarea.
3. Crear ejercicio/máquina, reutilizar, sin máquina, corregir Ad-hoc y backup con catálogos.
4. Adherencia cruzada, intensidad 80/123,3, `set_index`, e1RM bruto, etiquetas y `last_30_days`.
5. Exportar/importar día en semana activa y nueva; origen intacto; colisión como copia.
6. Auto-agenda 3/5 sesiones, conservar fechas, editar/borrar y reimportar sin mover.
7. Calendario a 320 px y TalkBack; abrir la sesión correcta.
8. Migración v4 con un backup real y revisión de estadísticas/temporadas.
9. IA con y sin Gemini Nano; bridge de Capacitor; tema claro sin FOUC.

---

## 7. Identidad y artefactos

- **appId:** `com.strength.app` · **appName:** “Strength Tracker”.
- **versionCode:** 10100 · **versionName:** 1.1.0 · **targetSdk/compileSdk:** 36 · **minSdk:** 28.
- Ambos derivan de `package.json`; ver [`docs/RELEASE.md`](docs/RELEASE.md).
- Permisos: solo `INTERNET` (sin transmisión de datos de usuario).
- **AAB de publicación:** `~/Descargas/StrengthTracker-1.1.0/StrengthTracker-1.1.0-release.aab` (2,59 MB, firmado con upload key).
- **APK de instalación (test key):** `~/Descargas/StrengthTracker-1.1.0/StrengthTracker-1.1.0-install-testkey.apk` (actualiza `revision-test.apk`).
- **APK de instalación (debug key):** `~/Descargas/StrengthTracker-1.1.0/StrengthTracker-1.1.0-install.apk` (actualiza `revision.apk`/`fase4.apk`).
- **APK QA (test key):** `~/Descargas/StrengthTracker-1.1.0/StrengthTracker-1.1.0-qa-testkey.apk` (actualiza `revision-qa.apk`).
- **APK QA (debug key):** `~/Descargas/StrengthTracker-1.1.0/StrengthTracker-1.1.0-qa.apk` (instalación paralela nueva).
- **Assets de ficha:** `~/Descargas/StrengthTracker-1.1.0/play-store/`.
- **Firma:** `~/.config/strengthapp/strengthapp-upload.jks` + `upload-key.properties`; copia de seguridad obligatoria.

### Firma

`android/keystore.properties` (gitignored) apunta a `~/.config/strengthapp/strengthapp-upload.jks`. El AAB generado el 2026-10-23 está firmado con esa upload key. Fallback: sin `keystore.properties`, `bundleRelease` se firma con debug (válido para probar, **no** para Play).

> **Acción obligatoria:** guarda una copia de `~/.config/strengthapp/` fuera del portátil. Play App Signing permite recuperar una upload key, pero no conviene depender de ello. No subas la keystore ni las contraseñas a Git.

---

## 8. Checklist Play Console

1. La cuenta de desarrollador ya está creada.
2. Crear app y rellenar la ficha con `play-assets/STORE-LISTING.md`.
3. Subir `StrengthTracker-1.1.0-release.aab` a pruebas internas.
4. Cuestionario de clasificación (esperado 3+).
5. Declaración de datos: no recopila datos.
6. Activar GitHub Pages y enlazar la política de privacidad pública.
7. Sustituir capturas demo por capturas reales del APK.
8. Si la cuenta es personal nueva: 12 testers / 14 días.

---

## 9. Veredicto

**F0–F7 están implementadas y verificadas; F8 deja documentación, migración y gates actualizados.** El AAB de 1.1.0 está firmado y listo para subir. Quedan la activación de GitHub Pages, la QA manual Android, la decisión sobre el bundle y los tests de Play Console. El gate de bundle original **no se declara cumplido**; se documenta como excepción pendiente de aceptación.

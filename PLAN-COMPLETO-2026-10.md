# Plan completo de implementación — StrengthApp (oct. 2026)

**Fecha:** 2026-10-23
**Estado:** **F0–F7 implementadas y verificadas; F8 documentado.** Pendientes: T-02 (firma), QA manual Android y aceptación de la excepción de bundle.
**Alcance:** importación/pegado/archivos, identidad de variantes, catálogos personalizados, creación manual de ejercicios, estadísticas, exportación/importación de día, auto-agenda, fechas editables y calendario.
**Fuera de alcance:** firma real (T-02), multi-semana (T-55), rediseño de UI, refactor completo de `ui.js`/`actions.js`, E2E Android (T-74), i18n y PWA.

**Regla de oro:** cada fase debe dejar la app funcional, con tests verdes y sin pérdida de datos. Si una fase falla, se revierte su commit y las fases anteriores siguen funcionando.

### Estado de ejecución (2026-10-23)

| Fase | Commit | Estado |
|---|---|---|
| F0 Baseline | `7b2f8c0` | ✅ |
| F1 Importación robusta | `47af47a` | ✅ |
| F2 Variantes y catálogos v4 | `f073d94` | ✅ |
| F3 Alta manual | `2ad957c` | ✅ |
| F4 Estadísticas | `6845112` | ✅ |
| F5 Día/sesión | `481b628` | ✅ |
| F6 Agenda | `3b541a8` | ✅ |
| F7 Calendario | `44745f1` | ✅ |
| F8 Cierre | commit de docs | ✅ Docs/verify · ⏳ QA Android · ⚠️ bundle con excepción |

**Verificación:** `npm run verify` exit 0 con **40 suites**; `npm run perf` render 0,37 ms / save 1,19 ms / analytics 0,26 ms (última ejecución, sin regresión > 20 %); bundle **276 464 B min / 70 143 B gzip -9**. La migración v4 se documenta en [`docs/MIGRACION-v4.md`](docs/MIGRACION-v4.md).

---

## 0. Resumen ejecutivo

El trabajo se divide en **cuatro bloques** y **nueve fases**:

| Bloque | Fases | Resultado |
|---|---|---|
| **A — Importación fiable** | F0, F1 | Semana y backup aceptan BOM/fences/prosa; archivos y portapapeles sin errores no capturados |
| **B — Identidad y estadísticas** | F2, F3, F4 | Variantes por ejercicio + máquina; catálogos personalizados; creación manual guiada; métricas correctas |
| **C — Día, agenda y calendario** | F5, F6, F7 | Exportar/importar un día; auto-agenda editable; calendario planificado vs completado |
| **D — Cierre** | F8 | Verify, bundle, documentación, QA manual y release notes |

**Duración estimada:** 22–28 días de implementación y verificación.
**Dependencia crítica:** F1 antes de F5; F2 antes de F3, F4 y F7.
**Bloqueo externo:** T-02 (firma real) sigue pendiente y no forma parte de este plan.

---

## 1. Objetivos irrenunciables

| ID | Objetivo | Criterio medible |
|---|---|---|
| **OI-01** | Importación tolerante | Semana, día y backup aceptan JSON puro, BOM, fences Markdown y prosa |
| **OI-02** | Cero errores no capturados | Ningún `unhandledrejection` en archivos, portapapeles o modales cerrados |
| **OI-03** | Cero pérdida de datos | Backup vacío, claves reservadas o import inválido no pueden borrar/contaminar la BD |
| **OI-04** | Variante = ejercicio + máquina | Máquinas distintas no comparten récord, e1RM, tendencia ni tonelaje |
| **OI-05** | Catálogos reutilizables | Ejercicios/máquinas personalizados persisten y se pueden elegir después |
| **OI-06** | Creación manual guiada | El usuario elige ejercicio y máquina existentes o crea nuevos; nunca se guarda “Ad-hoc” por defecto |
| **OI-07** | Día exportable/importable | Un día se exporta, se previsualiza y se importa en la semana activa o en una nueva |
| **OI-08** | Agenda editable | La importación asigna fechas por defecto, solo rellena huecos y permite corregirlas sin abrir cada día |
| **OI-09** | Calendario claro | Se ven días planificados, completados, fuera de plan y vencidos |
| **OI-10** | Estadísticas correctas | Adherencia por claves de sesión, intensidad con referencia histórica, `set_index`, e1RM bruto y etiquetas claras |
| **OI-11** | Compatibilidad | JSON válido actual, exportación, backups v3 y datos existentes siguen funcionando |
| **OI-12** | Tests primero | Cada fase entra con test que falla antes del fix; `npm run verify` verde |

---

## 2. Invariantes de no regresión

1. **No cambiar el esquema sin migración aditiva e idempotente.** v3 → v4 solo añade `catalogs` y remapea claves; no borra semanas, sesiones, series ni temporadas.
2. **Antes de migrar, copia de seguridad.** Se guarda una copia `STORE_KEY__pre_v4`. Si no se puede guardar, la migración no se persiste y se avisa.
3. **La importación de semana actual sigue funcionando.** `validate.json` mantiene su firma y su resultado; los payloads con `week_ref`/`week` no cambian.
4. **La exportación de semana no cambia.** El nuevo formato es solo para día/sesión.
5. **No se auto-adivina la máquina de un ejercicio “Ad-hoc”.** Se marca “Máquina sin asignar” y se corrige manualmente.
6. **No se sobrescriben fechas existentes.** La auto-agenda solo rellena `scheduled_date` vacío.
7. **La semana de origen no se modifica.** Importar un día escribe solo en la semana destino elegida.
8. **La importación destructiva no es el defecto.** Un día con colisión crea copia; reemplazar exige confirmación explícita.
9. **No se toca `merge.js` para cambiar semántica.** Solo se añade la fusión de catálogos y guardas previas.
10. **No se añaden dependencias.** Sin librerías de calendario, JSON5, clipboard ni gráficos.
11. **No se toca la firma.** T-02 sigue bloqueado por credenciales del propietario.
12. **Rendimiento:** el calendario y la agenda se calculan O(n) por render; no se recorre la BD por cada celda.
13. **Bundle:** presupuesto original ≤ 12 KB min / ≤ 4 KB gzip y ≤ 62 000 B gzip. **No cumplido:** el alcance real añadió ~45,7 KB min / ~12,0 KB gzip; ver §11 y la excepción documentada.
14. **Un commit por fase.** Sin push hasta que el bloque esté verde.

---

## 3. Mapa de dependencias

| Fase | Depende de | Produce |
|---|---|---|
| **F0** Baseline | — | Red de seguridad, fixtures, tests rojos |
| **F1** Importación robusta | F0 | Parser único, archivos y portapapeles seguros |
| **F2** Variantes y catálogos | F1 | `importPayload`, `exerciseCatalog`, schema v4, remapeo |
| **F3** Creación manual | F2 | Selector de ejercicio/máquina, catálogos personalizados |
| **F4** Estadísticas | F2 | Adherencia, intensidad, set_index, e1RM bruto, etiquetas |
| **F5** Día/sesión | F1, F2 | Export/import de sesión, preview y destino |
| **F6** Agenda y fechas | F5 | Auto-agenda, fechas editables en semana |
| **F7** Calendario | F5, F6 | Vista mensual planificado vs completado |
| **F8** Cierre | Todas | Verify, bundle, docs, QA y release notes |

---

## 4. Decisiones de producto y datos

### 4.1 Decisiones cerradas

| ID | Decisión |
|---|---|
| **D-01** | El día se exporta con `payload_type: "session"` y `session` (o un único `sessions[]`). `week_ref` es opcional e informativo. |
| **D-02** | El destino del día se elige en preview: semana activa por defecto, otra semana o semana nueva. La semana de origen no se modifica automáticamente. |
| **D-03** | Si el `session_id` ya existe en el destino, por defecto se crea una copia con UUID nuevo. Reemplazar exige confirmación. |
| **D-04** | Auto-agenda: inicio hoy; cadencia 2 días; si hay 5+ sesiones, cadencia 1 día. Solo rellena fechas vacías. El usuario puede cambiarlo en preview. |
| **D-05** | Identidad de variante = ejercicio canónico + tipo de máquina normalizado. No se usa `machine_id` físico. |
| **D-06** | `General`, vacío y `Sin máquina` se unifican como “sin máquina”. `Ad-hoc` se mapea a `sin_asignar`, separado de “sin máquina”. |
| **D-07** | Los ejercicios manuales existentes con `machine_name: "Ad-hoc"` se muestran como “Máquina sin asignar” y se corrigen a mano. |
| **D-08** | Catálogos personalizados en `db.catalogs` con schema v4. Es aditivo; los catálogos base siguen en código. |
| **D-09** | Adherencia: planificadas por `scheduled_date`; completadas por estado de sesión; no planificadas se muestran aparte. |
| **D-10** | Intensidad: referencia = último e1RM `high` de la variante estrictamente anterior a la sesión. Sin referencia, la serie no entra en la distribución. |
| **D-11** | Calendario de solo lectura. No crea, mueve ni completa sesiones desde la celda. |
| **D-12** | `last_30_days` = hoy + 29 días anteriores (30 fechas naturales). |

### 4.2 Decisiones resueltas durante la ejecución

| ID | Decisión | Recomendación |
|---|---|---|
| **P-01** | ¿Cadencia 1 día para 5+ sesiones o siempre 2? | Mantener la heurística propuesta, editable en preview |
| **P-02** | ¿Permitir “Reemplazar sesión existente” en import de día? | Sí, pero oculto tras confirmación; copia por defecto |
| **P-03** | ¿Backup solo de temporadas? | Rechazar; exigir al menos una semana |
| **P-04** | ¿Migrar `ai.js` al parser compartido? | No en este plan; tarea posterior |
| **P-05** | ¿Mostrar aviso de normalización BOM/fences/prosa? | No en UI; log en consola |

**Resolución:** P-01 se implementó como D-04; P-02 como D-03; P-03 en F1 (se rechaza backup sin semanas); P-04 se mantiene fuera (el parser compartido no se aplicó a `ai.js`); P-05 se cumplió (sin aviso UI).

---

## 5. Fases

### Fase F0 — Baseline y red de seguridad

**Duración:** 0,5 día.
**Objetivo:** congelar el comportamiento actual y preparar fixtures antes de tocar datos.

**Trabajo:**

1. Ejecutar y registrar:
   ```bash
   npm run verify
   npm run perf
   git status --short
   ```
2. Anotar baseline: 30 suites, bundle 230 771 B min / 58 155 B gzip.
3. Crear fixtures de prueba con:
   - semana limpia;
   - backup v3;
   - sesión completada;
   - sesión pendiente;
   - ejercicio con `Ad-hoc`;
   - dos máquinas distintas para el mismo ejercicio;
   - temporada con `priority_exercise_keys`.
4. Crear tests que fallen para F1–F7.
5. Confirmar que fallan por la causa correcta, no por sintaxis.

**Test de control:**

```bash
node tests/test_import_payload.mjs      # rojo: módulo no existe
node tests/test_variant_identity.mjs    # rojo: claves duplicadas
node tests/test_session_export.mjs      # rojo: payload_type ausente
node tests/test_calendar_model.mjs      # rojo: módulo no existe
```

**Gate:** baseline verde + tests nuevos rojos por causa esperada.
**Rollback:** no aplica; solo tests y fixtures.

---

### Fase F1 — Importación robusta, pegado y archivos

**Duración:** 3–4 días.
**Objetivo:** que semana y backup importen desde textarea, portapapeles o archivo sin fallos ni pérdida de datos.

**Subfases:**

| Subfase | Objetivo | Duración |
|---|---|---:|
| **I0** | Tests de contrato | 0,25 d |
| **I1** | Parser único: BOM, fences, prosa | 0,75 d |
| **I2** | Tipo de payload y errores de ruta | 0,5 d |
| **I3** | Lectura de archivos robusta | 0,75 d |
| **I4** | Portapapeles unificado | 0,5 d |
| **I5** | Seguridad de backups y claves reservadas | 0,5 d |
| **I6** | Verify, bundle y docs | 0,5 d |

**Cambios principales:**

- Nuevo `www/js/importPayload.js` puro:
  - `parse(raw, { expected, maxChars })`;
  - `detectType(obj)`;
  - `assertType(detected, expected)`.
- `validate.js` usa el parser sin cambiar su API.
- `actions.js` usa un único `readImportFile` y `readClipboardText`.
- `ui.js` corrige mensajes y dispatcher.
- `validate.backupJSON` rechaza backups sin semanas.
- `doImport` usa `Object.hasOwn`.

**Lógica resumida:**

1. Intentar `JSON.parse` directo.
2. Si falla, quitar BOM, fences y extraer objeto balanceado.
3. Detectar `week`, `session` o `backup`.
4. Error claro si el tipo no corresponde al modal.
5. Leer archivo/portapapeles sin rechazos sin capturar.
6. Nunca escribir en un textarea que ya no existe.

**Tests de control:**

- BOM, fences y prosa en semana y backup.
- Llaves dentro de strings.
- JSON doblemente codificado.
- Archivo vacío, error de lector, modal cerrado, lecturas antiguas.
- Portapapeles vacío/no disponible/timeout.
- Backup vacío y claves reservadas.
- Semana en modal de backup y viceversa.

**Gate:**

```bash
node tests/test_import_payload.mjs
node tests/test_file_input.mjs
node tests/test_clipboard_import.mjs
node tests/test_data_integrity.mjs
node tests/test_preview_import.mjs
npm run verify
```

**Rollback:** revertir F1; la app vuelve a `JSON.parse` directo y a los handlers anteriores. No hay cambios de esquema.

**Anexo:** el detalle extendido está en [`PLAN-IMPORTACION-ROBUSTA.md`](PLAN-IMPORTACION-ROBUSTA.md), que forma parte de este plan como Anexo A.

---

### Fase F2 — Identidad de variantes, catálogos y schema v4

**Duración:** 3–4 días.
**Objetivo:** que cada variante sea ejercicio canónico + tipo de máquina, y que los catálogos personalizados persistan y viajen en backups.

#### F2.1 Normalización canónica

**Archivos:** `www/js/exerciseCatalog.js`.

**Lógica:**

1. Crear `normalizeCatalogKey(value)`:
   - trim;
   - minúsculas;
   - eliminar diacríticos (`Máquina` → `maquina`);
   - colapsar no alfanuméricos a `_`;
   - recortar `_` sobrantes.
2. Crear un índice de máquinas con:
   - `MACHINE_CATALOG` por `equipment_csv`;
   - nombre;
   - `machine_id`;
   - alias normalizados.
3. Resolver máquina:
   - candidatos: `equipment_csv_name`, `machine_name`;
   - si el primero es genérico y el segundo específico, gana el específico;
   - si ambos son específicos y difieren, gana `equipment_csv_name`;
   - `General`, vacío, `Sin máquina` → `general`;
   - `Ad-hoc` → `sin_asignar`.
4. Crear `buildVariantKey(exerciseId, machineRef, catalogs)`:
   - ejercicio canónico vía `normalizeExerciseId`;
   - si no hay ejercicio, fallback a nombre normalizado;
   - si máquina = `general`, clave sin sufijo;
   - si no, `${exercise}-${machineKey}`.
5. Añadir el campo aditivo `canonical_exercise_id` al ejercicio:
   - `exercise_id` sigue siendo el identificador único de la entrada;
   - `canonical_exercise_id` es el ID de catálogo usado por la analítica;
   - si falta (datos antiguos), se usa `normalizeExerciseId(exercise_id)`;
   - evita que un sufijo de unicidad o un UUID fragmente la variante.
6. No se añade `machine_id` físico. La máquina se resuelve por `equipment_csv_name`, `machine_name` y el catálogo normalizado.

**Tests de control:**

- `Máquina` vs `Maquina` → misma clave.
- `General`, vacío y `Sin máquina` → misma clave.
- `Ad-hoc` → `sin_asignar`, distinto de `general`.
- `equipment_csv_name: "Machine"` + `machine_name: "Hammer Strength"` → `hammer_strength`.
- `Press pecho` en Hammer vs Pure → claves distintas.
- `buildVariantKey` y `analytics.exerciseKey` devuelven lo mismo.
- Dos entradas con distinto `exercise_id` pero mismo `canonical_exercise_id` + máquina → misma variante.
- Datos antiguos sin `canonical_exercise_id` → fallback estable.

#### F2.2 Esquema v4 y catálogos

**Archivos:** `config.js`, `utils.js`, `validate.js`, `backup.js`, `merge.js`.

**Estructura:**

```js
catalogs: {
  exercises: {
    "custom_press_pecho_inclinado": {
      id: "custom_press_pecho_inclinado",
      name: "Press inclinado custom",
      group: "pecho",
      pattern: "empuje_horizontal",
      custom: true,
      created_at: "...",
      modified_at: "..."
    }
  },
  machines: {
    "custom_maquina_polea": {
      id: "custom_maquina_polea",
      name: "Máquina de polea",
      equipment_csv: "Máquina de polea",
      custom: true,
      created_at: "...",
      modified_at: "..."
    }
  }
}
```

**Lógica:**

1. `DB_SCHEMA_VERSION = 4`.
2. `migrateSchema`:
   - añade `catalogs` vacío si falta;
   - no toca semanas/sesiones;
   - remapea `priority_exercise_keys`;
   - es idempotente.
3. Antes de persistir v4:
   - escribir copia `STORE_KEY__pre_v4`;
   - si falla el guardado, no persistir la migración y avisar.
4. `backupJSON`:
   - conserva `catalogs` si existen;
   - sanitiza IDs y nombres;
   - rechaza claves reservadas.
5. `mergeEngine`:
   - fusiona catálogos por ID y `modified_at`;
   - no toca los catálogos base.
6. `exportToJSON` de backup incluye `catalogs`.

**Tests de control:**

- Migración v3 → v4 idempotente.
- Copia pre-v4 existe antes de escribir.
- Cuota llena → no se persiste v4, datos v3 intactos.
- Backup v3 sin catálogos → migra a v4 vacío.
- Backup v4 → round-trip conserva catálogos.
- Merge de catálogos: gana el más reciente; IDs base no se sobrescriben.
- `priority_exercise_keys` remapeadas y sin duplicados.

#### F2.3 Remapeo de temporadas

**Lógica:**

1. Recorrer todos los ejercicios de la BD.
2. Calcular clave antigua y nueva.
3. Construir `oldKey -> newKey`.
4. Para cada temporada:
   - mapear cada `priority_exercise_key`;
   - si no hay coincidencia, normalizar con la nueva función;
   - deduplicar conservando orden.
5. No borrar temporadas ni sesiones.

**Tests de control:**

- Temporada con `press_pecho-general` → `press_pecho`.
- Temporada con `press_pecho-maquina` y `press_pecho-maquina` duplicado → una sola clave.
- Clave desconocida se conserva normalizada.
- La migración no cambia `weeks`.

**Gate:**

```bash
node tests/test_variant_identity.mjs
node tests/test_data_integrity.mjs
node tests/test_seasons.mjs
node tests/test_analytics.mjs
npm run verify
```

**Rollback:** revertir F2. La migración v4 no se ejecuta; los datos v3 siguen intactos. Si ya se migró, restaurar copia pre-v4.

---

### Fase F3 — Creación manual de ejercicios y máquinas

**Duración:** 1,5–2 días.
**Objetivo:** eliminar el alta por texto libre + “Ad-hoc” y permitir elegir o crear catálogo.

**Archivos:** `www/js/logic.js`, `www/js/ui.js`, `www/js/actions.js`, `www/js/exerciseCatalog.js`.

**Flujo de alta:**

1. Formulario 1:
   - `Ejercicio`: select con catálogo base + personalizados + `➕ Crear nuevo`.
   - `Máquina`: select con catálogo base + personalizados + `➕ Crear nueva` + `Sin máquina`.
   - `Series`, `Reps`, `Carga` planificadas.
2. Si elige “Crear nuevo ejercicio”:
   - formulario 2: nombre, grupo y patrón opcionales.
   - se crea `custom_<slug>` en `db.catalogs.exercises`.
   - vuelve al formulario 1 con el nuevo seleccionado.
3. Si elige “Crear nueva máquina”:
   - formulario 2: nombre.
   - se crea `custom_<slug>` en `db.catalogs.machines`.
4. Al guardar el ejercicio:
   - `canonical_exercise_id` = ID del catálogo elegido;
   - `exercise_id` = ID único de la entrada (`canonical_exercise_id` + máquina; si ya existe en la sesión, se reutiliza o se avisa, no se duplica);
   - `name` = nombre canónico;
   - `machine_name` = nombre de máquina o “Sin máquina”;
   - `equipment_csv_name` = `equipment_csv` o `""`;
   - no se usa `"Ad-hoc"`.
5. Si el usuario elige una entrada existente, no se llama a la IA.
6. La IA queda como sugerencia opcional, nunca como requisito.
7. En v1 no se renombran ni borran entradas personalizadas desde la UI; solo se crean y reutilizan. Así se evita romper variantes históricas por cambio de nombre.

**Corrección de “Ad-hoc”:**

- En la vista de ejercicio, si `machine_name === "Ad-hoc"`:
  - mostrar badge “Máquina sin asignar”;
  - botón “Asignar máquina”;
  - al guardar, actualizar `machine_name`/`equipment_csv_name`;
  - no cambiar el `exercise_id` ni el histórico de series.
- No migrar automáticamente ningún “Ad-hoc”.

**Edición:**

- `editExercise` permite cambiar ejercicio y máquina.
- Aviso: “Cambiar la máquina cambia la variante estadística; no se reescriben las series”.
- Guardar actualiza metadatos; las series permanecen.

**Tests de control:**

- Alta con ejercicio + máquina existentes → IDs correctos.
- Alta con ejercicio nuevo → aparece en catálogo y se reutiliza.
- Alta con máquina nueva → aparece en catálogo y se reutiliza.
- Alta sin máquina → `general`.
- Nombre duplicado normalizado → reutiliza entrada, no duplica.
- Ejercicio + máquina ya presente en la sesión → no duplica; avisa.
- “Ad-hoc” se muestra como “Sin asignar”.
- Asignar máquina cambia la variante y no pierde series.
- Backup/export/import conserva catálogos personalizados.
- Sin IA disponible, el alta funciona igual.

**Gate:**

```bash
node tests/test_exercise_catalog.mjs
node tests/test_data_integrity.mjs
node tests/test_form_validation.mjs
npm run verify
```

**Rollback:** revertir F3. El alta antigua por nombre sigue disponible hasta el siguiente commit; los catálogos personalizados no se borran.

---

### Fase F4 — Estadísticas correctas

**Duración:** 3–4 días.
**Objetivo:** corregir adherencia, intensidad, series recientes, e1RM bruto, etiquetas y periodos.

**Archivos:** `www/js/analytics.js`, `www/js/ui.js`, `www/js/actions.js`, `tests/test_analytics*.mjs`.

#### F4.1 Adherencia por claves de sesión

**Modelo:**

```text
plannedKeys   = sesiones con scheduled_date dentro del periodo
completedKeys = sesiones con status completed
onTimeKeys    = plannedKeys ∩ completedKeys
unplannedKeys = completedKeys - plannedKeys
adherence     = plannedKeys.size ? onTimeKeys.size / plannedKeys.size * 100 : null
```

- La fecha de finalización no decide la adherencia; decide el calendario y las sesiones no planificadas.
- `completed_sessions` sigue existiendo, pero significa “planificadas completadas”.
- Añadir `unplanned_completed_sessions`.
- Añadir `planned_session_keys`, `completed_planned_session_keys`, `unplanned_completed_session_keys`.

**UI:**

- Si hay planificadas: `X%` + `X/Y planificadas`.
- Si no hay planificadas y sí no planificadas: `—` + `N no planificadas`.
- Si no hay nada: `—` + `Sin sesiones planificadas`.

**Tests de control:**

| Escenario | Periodo | Esperado |
|---|---|---|
| Pendiente + completada sin fecha | cualquiera | 0%, 1 no planificada |
| Programada 1 ago, completada 2 ago | 1 ago | 100%, 0 no planificadas |
| Programada 31 jul, completada 1 ago | 1 ago | —, 1 no planificada |
| Programada 1 ago, pendiente | 1 ago | 0% |
| Sin planificadas, una completada | mes | —, 1 no planificada |
| Dos planificadas, una completada | mes | 50% |

#### F4.2 Intensidad con referencia histórica

**Lógica:**

1. Construir exposiciones `high` por variante con todo el histórico, no solo con el periodo seleccionado.
2. Para cada sesión del periodo, buscar la última exposición `high` **estrictamente anterior** a la sesión (fecha + `session_key`) en ese histórico completo.
3. Si no hay referencia, omitir la serie de la distribución.
4. `ratio = carga / referencia * 100`.
5. Zonas: `<60`, `60–69`, `70–79`, `80–89`, `≥90`.

**Test de control:**

- Histórico: 100 × 5 @2 → e1RM 123,3 kg.
- Sesión actual: 80 × 5 @2 → e1RM 98,7 kg.
- Resultado esperado: 64,9% → zona `60–69`, no `80–89`.
- Sin histórico previo → sin referencia, no 100%.

#### F4.3 `set_index` y sets recientes

- Corregir `h.setIndex` → `h.set_index` en `renderExerciseHistory`.
- Añadir test de render o de datos que garantice que la columna “Set” no queda vacía.
- Mantener `set_index` en CSV/JSON.

#### F4.4 e1RM bruto visible

- Mostrar `raw_e1rm` junto al ajustado en:
  - histórico del periodo;
  - sets recientes;
  - tooltip de rendimiento;
  - export JSON.
- Añadir columna “e1RM bruto” sin eliminar la ajustada.
- Mantener el mejor e1RM solo con `high`.

#### F4.5 Etiquetas y periodos

- “e1RM referencia” → “e1RM de referencia” + variante o “Global”.
- “Adherencia” → “Adherencia al plan” + detalle.
- “Intensidad” → indicar variante y referencia.
- Historial: nombre + máquina siempre visible.
- `last_30_days`: 30 fechas naturales (hoy + 29).
- Tests de límites de mes/año y cambio de hora.

**Gate:**

```bash
node tests/test_analytics.mjs
node tests/test_analytics_periods.mjs
node tests/test_seasons.mjs
node tests/test_ui_p3.mjs
npm run verify
```

**Rollback:** revertir F4. Las métricas vuelven al cálculo anterior; no se tocan datos.

---

### Fase F5 — Exportación e importación de día/sesión

**Duración:** 3–4 días.
**Objetivo:** exportar un día como unidad y reimportarlo en otra semana sin modificar la de origen.

#### F5.1 Contrato de exportación

**Archivo:** `www/js/logic.js` (`exportSession`).

```json
{
  "payload_type": "session",
  "schema_version": 4,
  "exported_at": "2026-10-23T...",
  "source_week": {
    "week_id": "w_...",
    "week_number": 12
  },
  "session": {
    "session_id": "s_...",
    "title": "Día 1",
    "scheduled_date": "2026-10-24",
    "session_completion": { "status": "pending", "started_at": null, "completed_at": null },
    "exercises": [],
    "session_notes": "",
    "modified_at": "..."
  }
}
```

- `week_ref` no se incluye para no confundir con importación de semana.
- También se acepta `sessions: [session]` con un único elemento.
- El export no modifica nada.
- Botón “Exportar día JSON” en la vista de sesión y en cada tarjeta de la semana.
- `actions.exportSession` descarga el payload con nombre `session_<id>_<fecha>.json`.

#### F5.2 Validación

**Archivos:** `www/js/validate.js`, `www/js/importPayload.js`.

- `validate.sessionPayload(str)`:
  - acepta `payload_type: "session"`;
  - acepta `session` o un único `sessions[]`;
  - `week_ref` opcional e informativo;
  - sanitiza sesión con `sanitizeSessionObject`, extraído de `sanitizeWeekObject` sin cambiar el comportamiento de semana;
  - valida límites de ejercicios/series;
  - `session_id` inseguro → UUID;
  - conserva `scheduled_date`, completion y notas;
  - conserva `canonical_exercise_id` y normaliza la máquina.

#### F5.3 Preview y destino

**Archivos:** `actions.js`, `ui.js`.

- Nuevo modal `import_session_preview` o `importPreview.kind === 'session'`.
- Muestra:
  - título, fecha, ejercicios, series;
  - origen;
  - destino: semana activa (por defecto si existe), otra semana, o nueva;
  - fecha programada editable;
  - opción “Crear copia” (por defecto) o “Reemplazar existente” (confirmación).
- La semana de origen solo se modifica si el usuario la elige explícitamente como destino.
- Si el destino es una semana nueva:
  - `week_number = max + 1`;
  - `week_id = uuid`;
  - `source = "Importado"`.
- Si hay colisión de `session_id`:
  - copia con UUID nuevo;
  - título sin cambios.
- Si se elige reemplazar:
  - confirmar;
  - conservar el `session_id` del destino;
  - no tocar otras sesiones.

#### F5.4 Persistencia

**Archivo:** `logic.js`.

- `importSessionIntoWeek(cleanSession, targetWeekId, options)`.
- Solo escribe en `targetWeekId`.
- `utils.save` con backup.
- Si falla el guardado, no mutar la BD.
- `source_week` nunca se usa como destino implícito.

**Tests de control:**

- Round-trip: exportar sesión → importar → mismos ejercicios/series/completion.
- Importar en semana activa.
- Importar en semana nueva.
- Importar en otra semana y verificar que la de origen no cambió.
- Colisión de `session_id` → copia.
- Reemplazo explícito → una sola sesión, datos actualizados.
- Payload con BOM/fences/prosa.
- Payload de semana en modal de día → error que indica Importar semana.
- Payload de backup → error que indica Backups.
- Semana import sigue aceptando `week_ref`.

**Gate:**

```bash
node tests/test_session_export.mjs
node tests/test_preview_import.mjs
node tests/test_data_integrity.mjs
npm run verify
```

**Rollback:** revertir F5. La exportación/importación de semana sigue intacta.

---

### Fase F6 — Auto-agenda y fechas editables

**Duración:** 2–3 días.
**Objetivo:** asignar fechas a sesiones importadas y corregirlas sin entrar en cada día.

#### F6.1 Algoritmo de agenda

**Archivo nuevo:** `www/js/scheduling.js` (puro) o funciones en `logic.js`.

```js
scheduleSessions(sessions, {
  startDate,
  cadenceDays,
  preserveExisting
}) => sessions
```

**Reglas:**

1. `startDate` por defecto = hoy local.
2. `cadenceDays` por defecto = 2; si `sessions.length >= 5`, 1.
3. Solo rellenar `scheduled_date` vacío/null.
4. Si una sesión está completada y no tiene fecha:
   - usar la fecha de `completed_at` (día local), no la fecha de agenda.
5. No mover fechas existentes.
6. No programar sesiones completadas en el futuro.
7. Aritmética de fechas local, sin UTC.
8. Idempotente: reimportar no mueve fechas ya asignadas.

#### F6.2 Preview de importación de semana

- Añadir controles:
  - checkbox “Programar automáticamente” (por defecto activo si hay pendientes);
  - fecha de inicio;
  - cadencia 1/2/3 días;
  - lista de fechas calculadas.
- Si el usuario cambia inicio/cadencia, recalcular solo huecos.
- No guardar nada hasta confirmar.
- Mostrar “X fechas existentes se conservan”.

#### F6.3 Edición inline en semana

- En `renderWeek`, cada tarjeta de sesión muestra:
  ```html
  <input type="date"
         value="..."
         data-change-action="updateScheduledDate"
         data-week-id="..."
         data-session-id="...">
  ```
- `actions.updateScheduledDate(date, weekId, sessionId)`:
  - usa los IDs del target, no solo `activeSessionId`;
  - valida fecha;
  - guarda;
  - toast;
  - no re-render completo si no hace falta.
- En la sesión, mantener el input existente y pasar también los IDs.
- Fechas vacías permitidas: borrar `scheduled_date`.

**Tests de control:**

- 3 sesiones, inicio hoy, cadencia 2 → hoy, +2, +4.
- 5 sesiones → cadencia 1 por defecto.
- Fechas existentes se conservan.
- Fechas vacías se rellenan.
- Completada sin fecha usa `completed_at`.
- Cambio de mes/año y DST correcto.
- Reimport idempotente.
- Editar fecha en semana actualiza la sesión correcta, no la activa.
- Borrar fecha deja `null`.
- No se programa si el usuario desactiva la opción.

**Gate:**

```bash
node tests/test_scheduling.mjs
node tests/test_week_numbering.mjs
node tests/test_data_integrity.mjs
npm run verify
```

**Rollback:** revertir F6. La importación sigue funcionando sin agenda; las fechas existentes no se tocan.

---

### Fase F7 — Calendario planificado vs completado

**Duración:** 3–4 días.
**Objetivo:** ver de un vistazo qué días hay plan, qué se completó y qué quedó fuera de plan.

**Archivo nuevo:** `www/js/calendar.js` (puro) + render en `ui.js`.

**Modelo:**

```js
calendar.buildMonth(db, year, month) => {
  year, month,
  days: [{
    date,
    planned: [sessionRef],
    completed: [sessionRef],
    completedPlanned: [sessionRef],
    completedUnplanned: [sessionRef],
    overdue: [sessionRef],
    isToday
  }],
  counts: { planned, completed, completedPlanned, completedUnplanned, overdue }
}
```

**Reglas:**

1. Planificado: `scheduled_date === date` y estado no completado.
2. Completado: `session_completion.status === "completed"` y fecha de finalización === date.
3. Completado planificado: misma sesión en planificado y completado.
4. Completado fuera de plan: completado sin `scheduled_date` o con fecha distinta.
5. Vencido: `scheduled_date < hoy` y no completado.
6. No se mezclan sesiones de semanas distintas si comparten fecha; se listan todas.
7. No se muta la BD.

**UI:**

- Botón “Calendario” en Inicio/Planes.
- Estado `calendarMonth` (año-mes).
- Cabecera con mes, anterior/siguiente/hoy.
- Grid lunes-domingo, 7 columnas.
- Marcadores:
  - planificado: borde;
  - completado planificado: relleno;
  - completado fuera de plan: acento;
  - vencido: aviso;
  - hoy: borde grueso.
- Al tocar un día: lista de sesiones; tocar una abre semana/sesión.
- Sin sesiones: no acción.
- Accesibilidad: `aria-label` por día, texto además de color.

**Tests de control:**

- Mes vacío.
- Solo planificado.
- Solo completado.
- Planificado + completado.
- Completado fuera de plan.
- Vencido.
- Cruce de mes/año.
- Cambio de hora.
- `buildMonth` no muta la BD.
- Navegación anterior/siguiente/hoy.
- Click en sesión abre el destino correcto.

**Gate:**

```bash
node tests/test_calendar_model.mjs
node tests/test_ui_p3.mjs
npm run verify
```

**Rollback:** revertir F7. No hay cambios de datos.

---

### Fase F8 — QA, documentación y cierre

**Duración:** 2–3 días.

**Trabajo:**

1. `npm run build`
2. `npm run verify`
3. `npm run perf`
4. Revisar bundle:
   - incremento total ≤ 12 KB min / ≤ 4 KB gzip;
   - total gzip ≤ 62 000 B.
5. QA manual Android.
6. Actualizar:
   - `status.md`
   - `PLAN-IMPLEMENTACION-2026-10.md`
   - `PLAN_MEJORAS.md` (backlog)
   - `PLAN-COMPLETO-2026-10.md`
   - `CHANGELOG.md`
   - `AUDITORIA-2026-10.md` si aplica
7. Añadir notas de migración v4:
   - backup previo;
   - cambios de variante;
   - catálogos;
   - compatibilidad.
8. Confirmar que T-02 sigue pendiente y no se han inventado credenciales.

**Gate final (2026-10-23):**

- [x] `npm run verify` exit 0 (40 suites).
- [x] `npm run perf` sin regresión > 20 %.
- [ ] Bundle dentro del presupuesto. **No cumplido:** excepción documentada en §11.1, pendiente de aceptación.
- [ ] Migración v3 → v4 probada con backup real. **Parcial:** fixture v3 y backups sintéticos; falta backup real en dispositivo.
- [x] Import semana/día/backup con BOM/fences/prosa.
- [x] Archivos y portapapeles sin unhandled rejection.
- [x] Variantes separadas por máquina.
- [x] Estadísticas corregidas.
- [x] Auto-agenda no sobrescribe fechas.
- [x] Calendario correcto (modelo y render; QA visual Android pendiente).
- [x] Documentación actualizada.
- [x] Árbol limpio tras el commit de cierre F8.
- [ ] QA manual Android (bloqueada por dispositivo/entorno).
- [x] T-02 confirmado pendiente; no se inventaron credenciales.

---

## 6. Matriz de tests por área

### Importación

| Caso | Esperado | Suite |
|---|---|---|
| JSON puro semana | Igual que hoy | `test_import_payload` |
| BOM semana | Importa | `test_import_payload` |
| Fence semana | Importa | `test_import_payload` |
| Prosa semana | Importa | `test_preview_import` |
| BOM backup | Restaura | `test_data_integrity` |
| Backup vacío | Rechazado | `test_data_integrity` |
| Archivo vacío | Error | `test_file_input` |
| Lector falla | `{ ok:false }` | `test_file_input` |
| Modal cerrado | No lanza | `test_file_input` |
| Portapapeles backup | “Fusionar o Sobrescribir” | `test_clipboard_import` |

### Identidad y catálogos

| Caso | Esperado | Suite |
|---|---|---|
| `Máquina`/`Maquina` | Misma clave | `test_variant_identity` |
| General/vacío/Sin máquina | Misma clave | `test_variant_identity` |
| Ad-hoc | `sin_asignar` | `test_variant_identity` |
| Hammer vs Pure | Claves distintas | `test_variant_identity` |
| Migración v4 | Idempotente | `test_data_integrity` |
| Backup v4 | Conserva catálogos | `test_data_integrity` |
| Temporada prioritaria | Remapeada | `test_seasons` |

### Creación manual

| Caso | Esperado | Suite |
|---|---|---|
| Ejercicio existente + máquina | IDs correctos | `test_exercise_catalog` |
| Ejercicio nuevo | Persiste y reutiliza | `test_exercise_catalog` |
| Máquina nueva | Persiste y reutiliza | `test_exercise_catalog` |
| Sin máquina | `general` | `test_exercise_catalog` |
| Ad-hoc | “Sin asignar” | `test_exercise_catalog` |
| Asignar máquina | Cambia variante sin perder series | `test_exercise_catalog` |

### Estadísticas

| Caso | Esperado | Suite |
|---|---|---|
| Adherencia con fechas cruzadas | 100% | `test_analytics` |
| Pendiente + completada sin fecha | 0% + no planificada | `test_analytics` |
| Intensidad 80/123,3 | 64,9% / 60–69 | `test_analytics` |
| Sin referencia previa | Omitida | `test_analytics` |
| `set_index` | Visible | `test_ui_p3` |
| e1RM bruto | Visible | `test_ui_p3` |
| `last_30_days` | 30 fechas | `test_analytics_periods` |

### Día/sesión y agenda

| Caso | Esperado | Suite |
|---|---|---|
| Round-trip sesión | Datos intactos | `test_session_export` |
| Importar en semana nueva | Crea semana | `test_session_export` |
| Origen no cambia | Semana intacta | `test_session_export` |
| Colisión | Copia | `test_session_export` |
| Auto-agenda 3 sesiones | +0/+2/+4 | `test_scheduling` |
| Fechas existentes | Se conservan | `test_scheduling` |
| Reimport idempotente | No mueve | `test_scheduling` |
| Editar fecha inline | Sesión correcta | `test_scheduling` |

### Calendario

| Caso | Esperado | Suite |
|---|---|---|
| Solo planificado | Marcador plan | `test_calendar_model` |
| Solo completado | Marcador completado | `test_calendar_model` |
| Fuera de plan | Marcador acento | `test_calendar_model` |
| Vencido | Marcador aviso | `test_calendar_model` |
| Cruce de mes | Días correctos | `test_calendar_model` |
| Sin mutación | BD igual | `test_calendar_model` |

---

## 7. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| Migración v4 pierde datos | Baja | Muy alto | Copia pre-v4; migración idempotente; fixture v3 + backup real en QA; no persistir si falla el backup |
| Cambio de claves altera estadísticas históricas | Alta | Medio | Remapear temporadas; notas de release; tests de claves; no tocar series |
| “Ad-hoc” se mezcla con “General” | Media | Alto | `sin_asignar` separado; no auto-guess; badge y corrección manual |
| Importar día duplica sesiones | Alta | Medio | Copia por defecto; aviso de colisión; opción reemplazar con confirmación |
| Auto-agenda mueve fechas buenas | Media | Alto | Solo rellena vacías; preview; idempotencia; tests |
| Calendario lento | Baja | Medio | Modelo O(n) por render; sin recorrer BD por celda |
| Portapapeles falla en Capacitor | Media | Medio | Fallback long-press; no añadir plugin sin QA |
| Picker Android no abre | Baja | Medio | QA; si falla, `<label for>` en tarea aparte |
| Bundle crece | **Confirmada** | Medio | Presupuesto original superado; excepción documentada y decisión pendiente (§11.1) |
| T-02 bloquea release | Alta | Alto | No forma parte de este plan; sigue pendiente de credenciales |

---

## 8. Definición de Done global

- [x] OI-01…OI-12 cumplidos (con la excepción de bundle OI-12 y la QA manual).
- [x] Tests nuevos y los 30 existentes en verde (40 suites).
- [x] `npm run verify` exit 0.
- [x] `npm run perf` dentro de umbral.
- [ ] Bundle dentro del presupuesto. **No cumplido:** excepción documentada en §11.1.
- [x] Migración v3 → v4 probada y reversible por copia (fixture; falta backup real).
- [x] Backup v3 y v4 importan correctamente.
- [x] Semana, día y backup con BOM/fences/prosa.
- [x] Archivos/portapapeles sin errores no capturados.
- [x] Variantes separadas por máquina.
- [x] Catálogos personalizados persistentes.
- [x] Creación manual sin “Ad-hoc”.
- [x] Estadísticas corregidas.
- [x] Día exportable/importable.
- [x] Auto-agenda editable y no destructiva.
- [x] Calendario planificado vs completado (modelo; QA visual pendiente).
- [x] Documentación actualizada.
- [ ] QA manual Android completado.
- [x] Árbol limpio tras el commit de cierre F8.

---

## 9. Estrategia de commits

Un commit por fase, con tests incluidos:

```text
7b2f8c0  docs: plan completo e importación robusta (F0)
47af47a  feat(import): parser tolerante y lectura robusta (F1)
f073d94  feat(catalog): identidad de variantes y catálogos v4 (F2)
2ad957c  feat(catalog): alta manual con catálogo y corrección de Ad-hoc (F3)
6845112  feat(analytics): adherencia, intensidad histórica y e1RM bruto (F4)
481b628  feat(session): exportar e importar un día sin tocar el origen (F5)
3b541a8  feat(agenda): programación automática y fechas editables (F6)
44745f1  feat(calendar): planificado, completado, fuera de plan y vencido (F7)
docs: estado, plan, changelog y notas de migración (F8)
```

Si una fase falla:

```bash
git revert <commit-de-la-fase>
```

Las fases anteriores permanecen.

---

## 10. QA manual

> **Estado 2026-10-23:** los casos automáticos están cubiertos por las 40 suites. Esta lista es la QA en dispositivo físico; **no se ha ejecutado completa** porque el entorno WSL2 ARM64 no puede compilar Android (falta `aapt2` linux-aarch64) y no hay dispositivo conectado.

### Importación

1. Semana con JSON puro, BOM, fences y prosa.
2. Backup con BOM, fences y prosa.
3. Archivo vacío y archivo enorme.
4. Cerrar modal mientras carga.
5. Pegar semana/backup con botón y con long-press.
6. Backup vacío: no debe borrar nada.

### Catálogos y ejercicios

1. Crear ejercicio con máquina existente.
2. Crear ejercicio nuevo y reutilizarlo.
3. Crear máquina nueva y reutilizarla.
4. Crear ejercicio sin máquina.
5. Abrir un “Ad-hoc” y asignar máquina.
6. Exportar/importar backup y comprobar catálogos.
7. Comprobar que dos máquinas distintas no comparten récord.

### Estadísticas

1. Sesión programada 1 y completada 2: adherencia 100%.
2. Sesión pendiente + completada sin fecha: 0% + no planificada.
3. Intensidad con histórico 100×5@2 y actual 80×5@2: 64,9%.
4. Sets recientes muestran número de set.
5. e1RM bruto visible.
6. Etiquetas de variante/máquina claras.
7. `last_30_days` = 30 fechas.

### Día y agenda

1. Exportar un día.
2. Importarlo en la semana activa.
3. Importarlo en una semana nueva.
4. Comprobar que la semana de origen no cambió.
5. Colisión de ID: crear copia.
6. Auto-agenda con 3 y 5 sesiones.
7. Fechas existentes se conservan.
8. Editar fecha desde la semana.
9. Reimportar sin mover fechas.

### Calendario

1. Día solo planificado.
2. Día completado.
3. Día completado fuera de plan.
4. Día vencido.
5. Cambio de mes/año.
6. Tocar sesión y abrir la vista correcta.

### Android

1. Selector de archivos desde Descargas y Drive.
2. Portapapeles con botón y long-press.
3. Teclado no tapa el textarea.
4. Calendario a 320 px.
5. TalkBack en calendario y formularios.

---

## 11. Presupuesto de rendimiento y tamaño

| Métrica | Límite | Resultado F8 (2026-10-23) |
|---|---|---|
| render | < 500 ms | ✅ 0,37 ms avg (p95 0,79 ms) |
| save | < 50 ms | ✅ 1,19 ms avg (p95 1,62 ms) |
| analytics | < 200 ms | ✅ 0,26 ms avg |
| Incremento bundle min | ≤ 12 KB | ❌ +45 693 B |
| Incremento bundle gzip | ≤ 4 KB | ❌ +11 988 B (gzip -9) |
| Bundle total gzip | ≤ 62 000 B | ❌ 70 143 B (gzip -9; 70 506 B gzip 6) |
| Calendario | O(n) por render | ✅ |
| Agenda | O(n) por importación | ✅ |
| Migración v4 | una vez, con copia previa | ✅ fixture/copia; ⏳ datos reales |

### 11.1 Excepción de bundle (no aprobada aún)

| Métrica | F0 | Límite | F7/F8 | Desviación |
|---|---:|---:|---:|---:|
| Minificado | 230 771 B | 242 771 B | **276 464 B** | **+33 693 B** |
| Gzip -9 | 58 037 B (plan: 58 155 B) | 62 000 B | **70 143 B** | **+8 143 B** |
| Incremento | — | +12 KB / +4 KB | **+45 693 B / +11 988 B** | **+33 693 B / +7 988 B** |

**Causa:** el alcance real (catálogos v4, alta guiada, import/export de día, agenda y calendario) sumó ~45,7 KB min. El presupuesto de 12 KB se fijó antes de implementar esas pantallas y no contemplaba el catálogo/UI añadidos.

**Experimentos seguros descartados:** `drop: ['console']` ahorra ~2,3 KB min / 0,8 KB gzip pero elimina diagnósticos; `legalComments:'none'` ahorra 82 B; `charset:'utf8'` reduce min pero empeora gzip. La mejor combinación no se acerca al límite.

**Decisión pendiente (D-15):** aceptar la excepción para 1.1.0 o abrir una fase específica de reducción (partir `ui.js`/catálogo, carga diferida, poda de vistas). No se recortan capacidades ni se añaden dependencias para maquillar la métrica.

---

## 12. Mapeo con el tablero existente

| Nueva fase | Tarea propuesta | Relación |
|---|---|---|
| F1 Importación | `T-76` | Nuevo bloque; incluye I0–I6 |
| F2 Variantes/catálogos | `T-77` | Nuevo; schema v4 |
| F3 Creación manual | `T-78` | Nuevo |
| F4 Estadísticas | `T-79` | Corrige analítica existente |
| F5 Día/sesión | `T-80` | Nuevo |
| F6 Agenda/fechas | `T-81` | Relacionado con T-57 |
| F7 Calendario | `T-68` | Tarea ya propuesta |
| F8 Cierre | `T-82` | QA/docs |

No se reutilizan IDs ocupados. `T-02` sigue pendiente y no se toca.

---

## Anexo A — Plan de importación robusta

El detalle extendido está en [`PLAN-IMPORTACION-ROBUSTA.md`](PLAN-IMPORTACION-ROBUSTA.md). Este anexo resume las subfases que forman parte de F1.

### A.1 Objetivos

- Aceptar BOM, fences y prosa.
- Cero errores no capturados.
- Cero pérdida de datos.
- JSON válido actual sin cambios.
- Un solo parser y un solo lector de archivos.
- Feedback correcto por tipo.
- Tests primero.
- Sin dependencias ni esquema nuevo en esta fase.

### A.2 Subfases

| Subfase | Contenido | Test de control |
|---|---|---|
| **I0** | Baseline y tests rojos | `test_import_payload`, `test_file_input` |
| **I1** | Parser `importPayload.js` | BOM, fences, prosa, doble encoding |
| **I2** | Tipo de payload y errores de ruta | Semana/backup/sesión |
| **I3** | `readImportFile` robusto | Archivo vacío, error, modal cerrado, carrera |
| **I4** | `readClipboardText` unificado | Vacío, no disponible, timeout, feedback |
| **I5** | Backup vacío y claves reservadas | `weeks:{}`, `__proto__` |
| **I6** | Verify, bundle y docs | `npm run verify`, `npm run perf` |

### A.3 Reglas de seguridad

- `validate.json` y `validate.backupJSON` conservan su firma.
- `doImport` usa `Object.hasOwn`.
- Backup sin semanas se rechaza.
- `__proto__`, `constructor`, `prototype` se rechazan.
- El parser no escribe en BD.
- El lector de archivos no escribe en un textarea inexistente.
- El portapapeles no lanza si el modal se cerró.

### A.4 Gate de salida

```bash
node tests/test_import_payload.mjs
node tests/test_file_input.mjs
node tests/test_clipboard_import.mjs
node tests/test_data_integrity.mjs
node tests/test_preview_import.mjs
npm run verify
```

---

## Anexo B — Orden de ejecución resumido

```text
F0  Baseline y red de seguridad
F1  Importación robusta
F2  Variantes, catálogos y schema v4
F3  Creación manual de ejercicios
F4  Estadísticas
F5  Día/sesión export/import
F6  Auto-agenda y fechas editables
F7  Calendario
F8  QA, docs y cierre
```

**Esfuerzo total estimado:** 22–28 días.

**Condición de inicio:** visto bueno al plan y a las decisiones D-01…D-12.
**Condición de release:** `npm run verify` verde, QA manual Android, migración probada con datos reales, T-02 resuelto por el propietario y decisión explícita sobre el bundle (aceptar la excepción o reducirlo).

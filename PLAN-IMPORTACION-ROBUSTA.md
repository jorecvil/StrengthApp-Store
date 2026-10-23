# Plan de implementación — Importación robusta, pegado y archivos

> **Anexo detallado de la Fase F1 del [Plan completo 2026-10](PLAN-COMPLETO-2026-10.md).**

**Fecha:** 2026-10-23
**Estado:** **Implementado en F1** (`47af47a`), verificado con las 40 suites actuales.
**Ámbito:** semana JSON, backup JSON, portapapeles y selección de archivos.
**Fuera de ámbito:** importación de día/sesión, auto-agenda, calendario, estadísticas, creación manual de ejercicios/máquinas y catálogos personalizados. El parser dejará preparado el tipo `session`, pero su UI se implementará en otro bloque.

**Regla de oro:** cada fase debe dejar la app en un estado funcional y verificable. Si una fase falla, se revierte su commit y las fases anteriores siguen funcionando.

---

## 1. Objetivos irrenunciables

| ID | Objetivo | Criterio medible |
|---|---|---|
| **OI-01** | Aceptar BOM, fences Markdown y prosa alrededor del JSON | Semana y backup importan los cuatro formatos; test dedicado |
| **OI-02** | Cero errores no capturados en pegado/archivo | Ningún `unhandledrejection` en los caminos probados |
| **OI-03** | Cero pérdida de datos por importación | Un backup vacío o inválido no puede sobrescribir la BD |
| **OI-04** | Compatibilidad total con JSON válido actual | Las 40 suites actuales siguen verdes sin cambios funcionales |
| **OI-05** | Un solo parser y un solo lector de archivos | No duplicar lógica entre semana, backup y futuras sesiones |
| **OI-06** | Feedback correcto por tipo de importación | Semana dice “Importar”; backup dice “Fusionar o Sobrescribir” |
| **OI-07** | Tests primero | Cada fase entra con un test que falla antes del fix |
| **OI-08** | Sin dependencias nuevas ni cambios de esquema | Sin `package.json` nuevo, sin migración de BD |
| **OI-09** | Sin cambios en exportación ni en datos existentes | Export JSON/CSV y BD intactos |
| **OI-10** | Documentación y bundle actualizados | `status.md`, plan, CHANGELOG y `www/dist/app.js` |

---

## 2. Invariantes de no regresión

Estas reglas no se negocian durante la implementación:

1. **JSON válido actual manda.** Si el contenido ya es JSON puro y correcto, el comportamiento debe ser idéntico al actual.
2. **No cambiar firmas públicas.** `validate.json(str)` sigue devolviendo la semana limpia; `validate.backupJSON(str)` sigue devolviendo el mismo objeto.
3. **No tocar el esquema.** No se cambia `DB_SCHEMA_VERSION`, `migrateSchema`, `seasons` ni `priority_exercise_keys`.
4. **No reemplazar `JSON.parse` globalmente.** Solo se cambia en las rutas de importación. `backup.js` y `utils.js` de almacenamiento no se tocan.
5. **No tocar `merge.js`.** Las guardas de seguridad se aplican antes de llamar al merge.
6. **No cambiar la UI.** Solo mensajes, estados y etiquetas. No se rediseñan modales ni navegación.
7. **Los helpers no escriben en la BD.** Solo leen texto, normalizan y rellenan el textarea. La escritura sigue en `logic.createWeekFromImport` y `restoreFromBackupJSON`.
8. **Nada de auto-reparación agresiva.** No se corrigen comas finales, comentarios ni comillas inteligentes. Solo se eliminan envoltorios (BOM, fences, prosa) y se valida el JSON.
9. **Límite de tamaño siempre activo.** Semana: `MAX_IMPORT_BYTES`; backup: `MAX_IMPORT_BYTES * 2`.
10. **Un commit por fase.** Si algo falla, `git revert <commit>` deja el resto intacto.

---

## 3. Evidencia y causa raíz

| Problema | Dónde | Causa |
|---|---|---|
| BOM rompe semana | `validate.js:47` | `JSON.parse` directo |
| Fences/prosa rompen semana | `validate.js:47` | `JSON.parse` directo |
| BOM/fences rompen backup | `validate.js:81` | `JSON.parse` directo |
| Archivo con modal cerrado lanza | `actions.js:923`, `actions.js:952` | `getElementById(...).value` sin guarda |
| Error de lectura no capturado | `actions.js:933`, `actions.js:962`, `ui.js:1707` | `reject()` sin error + dispatcher sin `catch` |
| Backup lee DOM fuera del `try` | `actions.js:1038` | Modal cerrado = excepción no capturada |
| Feedback de backup incorrecto | `ui.js:1545`, `actions.js:895` | Mensaje fijo “Importar” |
| Backup vacío puede sobrescribir | `validate.js:131` | Solo rechaza si había semanas y ninguna sobrevivió |
| `__proto__` en semana | `validate.js:145`, `actions.js:979` | No se comprueba clave reservada en semana |
| Archivo vacío se acepta | `actions.js:922` | No se valida `result.trim()` |

---

## 4. Arquitectura propuesta

### 4.1 Módulo puro nuevo

Crear `www/js/importPayload.js`. Sin DOM, sin estado, sin BD. Solo texto → objeto.

```js
export const importPayload = {
    // Limpia BOM, fences y extrae el objeto JSON balanceado.
    parse: (raw, options) => ({ data, type, normalized, method }),

    // Detecta week | session | backup | unknown.
    detectType: (obj) => 'week' | 'session' | 'backup' | 'unknown',

    // Error claro si el tipo no corresponde al modal.
    assertType: (detected, expected) => void
};
```

`options`:

```js
{
    expected: 'week' | 'session' | 'backup' | 'any',
    maxChars: MAX_IMPORT_BYTES
}
```

### 4.2 Algoritmo de parseo

Orden exacto, de más simple a más tolerante:

1. Validar que `raw` es string y no supera `maxChars`.
2. `trim()` estándar.
3. Intentar `JSON.parse` directo. Si funciona, devolver sin transformar.
4. Quitar BOM `\uFEFF` al inicio y repetir `trim()`.
5. Quitar fence Markdown:
   - primera línea ` ``` ` o ` ```json ` o `~~~`;
   - última línea de cierre;
   - sin regex sobre todo el documento.
6. Intentar `JSON.parse`.
7. Si falla, extraer el primer objeto/array JSON balanceado:
   - escanear una vez;
   - respetar strings y escapes;
   - contar `{}` y `[]`;
   - probar como máximo 20 candidatos;
   - cortar al llegar a `maxChars`.
8. Si el resultado parseado es un string que parece JSON, intentar un segundo parseo (máximo una vez).
9. Detectar tipo y validar contra `expected`.
10. Devolver `{ data, type, normalized, method }`.

**Eficiencia:** el caso normal (JSON puro) hace un solo `JSON.parse`. El escaneo balanceado solo se activa cuando el parseo directo falla. No hay regex catastrófica ni recorrido cuadrático sobre 5 MB.

### 4.3 Compatibilidad

`validate.js` conserva su API:

```js
json: (str) => {
    const { data } = importPayload.parse(str, {
        expected: 'week',
        maxChars: MAX_IMPORT_BYTES
    });
    const obj = data;
    // ...sanitización existente sin cambios...
}
```

`backupJSON` hace lo mismo con `expected: 'backup'` y conserva su `try/catch` para el mensaje “Backup JSON malformado”.

No se cambia el contrato de retorno. No se añaden campos a la semana ni al backup.

### 4.4 Lectura de archivos

Un único helper en `actions.js`:

```js
readImportFile(input, {
    targetId,
    maxBytes,
    expected
}) => Promise<{
    ok: boolean,
    text?: string,
    error?: string,
    cancelled?: boolean
}>
```

Reglas:

- `input?.files?.[0]`; si no hay archivo, `{ ok: false }`.
- Comprobar tamaño antes de leer.
- Comprobar que el textarea destino existe y sigue conectado.
- `FileReader` con `onload`, `onerror` y `onabort`.
- Nunca `reject()` sin error.
- Un `activeImportReader` module-level permite abortar al cerrar el modal.
- Token de lectura para ignorar resultados antiguos.
- `finally`: `input.value = ''`.
- `result.trim()` vacío → error “El archivo está vacío”.
- `handleFileSelect` y `handleBackupFileSelect` pasan a devolver `boolean` y a mostrar toasts específicos.

### 4.5 Portapapeles

Un único helper:

```js
readClipboardText({ maxChars }) => Promise<{
    ok: boolean,
    text?: string,
    reason?: 'unsupported' | 'empty' | 'timeout' | 'too_large' | 'error'
}>
```

Reglas:

- `navigator.clipboard?.readText`; si no existe, fallback guiado.
- Timeout de 2500 ms con `clearTimeout` en éxito/fallo.
- Texto vacío → guiar al textarea.
- Demasiado grande → error claro.
- Rellenar el textarea correcto.
- Mensaje según destino:
  - `jsonInput`: “Pegado · revisa y pulsa Importar”.
  - `backupJsonInput`: “Pegado · revisa y pulsa Fusionar o Sobrescribir”.
- El listener global de `paste` usa la misma tabla de mensajes.
- Si el textarea no existe, no lanzar y no escribir.

### 4.6 Detección de tipo

```js
week:
  payload_type === 'week' ||
  (week_ref/week && sessions es array)

backup:
  backup_meta + data ||
  export_meta + backups[] ||
  weeks como objeto

session:
  payload_type === 'session' ||
  session como objeto ||
  (sessions y no week_ref/week)

unknown:
  cualquier otro objeto
```

Si el tipo no coincide:

- Semana en modal de backup → “Esto parece una semana. Usa Importar plan.”
- Backup en modal de semana → “Esto parece un backup. Usa Backups → Restaurar.”
- Sesión en modal de semana → “La importación de sesiones se implementará en el bloque de día/sesión.”

---

## 5. Fases de implementación

### Fase I0 — Baseline y tests de contrato

**Objetivo:** congelar el comportamiento actual y escribir los tests que deben fallar.

**Duración:** 0,25 día.

**Trabajo:**

1. Ejecutar y registrar:
   ```bash
   npm run verify
   npm run perf
   git status --short
   ```
2. Anotar bundle actual: `276 464 B min / 70 143 B gzip -9` (excepción documentada; baseline F0: 230 771 B / 58 155 B).
3. Crear tests que fallen:
   - `tests/test_import_payload.mjs`
   - `tests/test_clipboard_import.mjs`
   - ampliar `tests/test_file_input.mjs`
   - ampliar `tests/test_preview_import.mjs`
   - ampliar `tests/test_data_integrity.mjs`
4. Confirmar que fallan por la razón correcta, no por error de sintaxis.

**Test de control:**

```bash
node tests/test_import_payload.mjs      # debe fallar: módulo no existe
node tests/test_file_input.mjs          # debe fallar: rechazo no controlado
```

**Gate:** baseline verde y tests nuevos rojos por causa esperada.

**Rollback:** no aplica; solo tests.

---

### Fase I1 — Parser único tolerante

**Objetivo:** aceptar BOM, fences y prosa sin tocar la validación existente.

**Duración:** 0,75 día.

**Archivos:**

- `www/js/importPayload.js` (nuevo)
- `www/js/validate.js`
- `tests/test_import_payload.mjs`
- `package.json` (añadir suite al script `test`)

**Lógica:**

1. Crear el módulo puro con las funciones de §4.1 y §4.2.
2. Integrar en `validate.json` con `expected: 'week'`.
3. Integrar en `validate.backupJSON` con `expected: 'backup'`.
4. Mantener intacto todo el código de sanitización posterior.
5. No tocar `ai.js` en esta fase.

**Tests de control:**

- JSON puro sigue funcionando exactamente.
- BOM al inicio.
- BOM + espacios.
- Fence ` ```json ` y ` ``` `.
- Prosa antes y después.
- Llaves dentro de strings.
- JSON doblemente codificado.
- Texto vacío.
- Texto sin JSON.
- Límite de tamaño.
- Semana con `week_ref` y con `week`.
- Backup con `backup_meta`, `weeks` raíz y `export_meta`.

**Gate:**

```bash
node tests/test_import_payload.mjs
node tests/test_preview_import.mjs
node tests/test_data_integrity.mjs
npm run verify
```

**Rollback:** revertir el commit. Los validadores vuelven a `JSON.parse` directo; el resto de la app no se ve afectado.

---

### Fase I2 — Integración de tipo y mensajes de error

**Objetivo:** evitar que el usuario importe el archivo equivocado y mejorar el diagnóstico.

**Duración:** 0,5 día.

**Archivos:**

- `www/js/validate.js`
- `www/js/actions.js`
- `tests/test_preview_import.mjs`
- `tests/test_data_integrity.mjs`

**Lógica:**

1. `importPayload.assertType` se llama dentro de `validate.json` y `validate.backupJSON`.
2. Los errores incluyen la ruta correcta:
   - semana en backup;
   - backup en semana;
   - sesión futura en semana.
3. `doImport` mantiene su `try/catch` y muestra el mensaje sin stack.
4. `restoreFromBackupJSON` mueve la lectura del DOM dentro del `try`.
5. No se implementa todavía la UI de importación de sesión.

**Tests de control:**

- Semana con BOM abre preview.
- Backup con BOM abre restauración.
- Backup en modal de semana → error que menciona “Backups”.
- Semana en modal de backup → error que menciona “Importar plan”.
- `session` en modal de semana → error claro de “no disponible”.
- Modal cerrado durante `doImport`/`restore` → toast controlado, sin excepción.

**Gate:**

```bash
node tests/test_preview_import.mjs
node tests/test_data_integrity.mjs
```

**Rollback:** revertir I2. El parser de I1 sigue funcionando.

---

### Fase I3 — Lectura de archivos robusta

**Objetivo:** que seleccionar un archivo nunca deje la promesa colgada, no escriba en un modal cerrado ni genere rechazos sin capturar.

**Duración:** 0,75 día.

**Archivos:**

- `www/js/actions.js`
- `www/js/ui.js` (solo dispatcher y mensajes)
- `tests/test_file_input.mjs`
- `tests/test_ui_fixes.mjs` si hace falta el feedback

**Lógica:**

1. Implementar `readImportFile` según §4.4.
2. `handleFileSelect` y `handleBackupFileSelect` delegan en el helper.
3. Abortar lectura activa al cerrar modal de importación/backups.
4. Dispatcher:
   ```js
   case 'handleFileSelect':
       await actions.handleFileSelect(target);
       break;
   ```
   con `try/catch` global para no dejar promesas sueltas.
5. Guardas en `doImport` y `restoreFromBackupJSON`.
6. No cambiar el markup del input en esta fase. Si el QA en Android demuestra que el picker no se abre, se abre una tarea aparte para usar `<label for>`.
7. Ampliar `accept` solo si el QA lo justifica:
   ```html
   accept=".json,application/json,text/plain,application/octet-stream"
   ```

**Tests de control:**

- Archivo válido carga y limpia el input.
- Mismo archivo se puede reelegir.
- Archivo vacío → error, no “cargado”.
- Archivo demasiado grande → error.
- `FileReader` falla → `{ ok: false }`, sin rechazo.
- `onabort` → `{ cancelled: true }`.
- Textarea eliminado durante la lectura → no lanza, no escribe.
- Dos lecturas seguidas → solo la última escribe.
- Cerrar modal durante la lectura → no lanza.
- Backup usa el mismo helper con su límite.

**Gate:**

```bash
node tests/test_file_input.mjs
node tests/test_change_dispatcher.mjs
npm run verify
```

**Rollback:** revertir I3. El parser y la validación siguen intactos.

---

### Fase I4 — Portapapeles unificado

**Objetivo:** un solo camino para pegar semana y backup, con feedback correcto y fallback fiable.

**Duración:** 0,5 día.

**Archivos:**

- `www/js/actions.js`
- `www/js/ui.js`
- `tests/test_clipboard_import.mjs`

**Lógica:**

1. Implementar `readClipboardText` según §4.5.
2. `pasteFromClipboard` y `pasteBackupFromClipboard` usan el helper.
3. Tabla de mensajes por `target.id`.
4. Listener global de `paste` usa la misma tabla.
5. Si no hay textarea, no hacer nada.
6. No añadir `@capacitor/clipboard` en esta fase. El fallback long-press sigue siendo la red de seguridad.

**Tests de control:**

- Semana: éxito, toast “Importar”.
- Backup: éxito, toast “Fusionar o Sobrescribir”.
- Portapapeles vacío → guía.
- API no disponible → guía.
- Timeout → guía.
- Texto demasiado grande → error.
- Textarea ausente → no lanza.
- `paste` manual en backup → mensaje correcto.

**Gate:**

```bash
node tests/test_clipboard_import.mjs
node tests/test_file_input.mjs
npm run verify
```

**Rollback:** revertir I4. El pegado manual con long-press sigue funcionando.

---

### Fase I5 — Seguridad de backups y claves reservadas

**Objetivo:** que una importación inválida no pueda vaciar o contaminar la base de datos.

**Duración:** 0,5 día.

**Archivos:**

- `www/js/validate.js`
- `www/js/actions.js`
- `tests/test_data_integrity.mjs`
- `tests/test_preview_import.mjs`

**Lógica:**

1. `backupJSON` rechaza backups sin semanas:
   ```js
   if (weekEntries.length === 0) {
       throw new Error('El backup no contiene semanas; no se puede restaurar');
   }
   ```
   Esto aplica a merge y replace. Un backup solo de temporadas no se acepta.
2. `sanitizeWeekObject` rechaza `__proto__`, `constructor` y `prototype` como `week_id`.
3. `doImport` usa `Object.hasOwn(db.weeks, id)`.
4. `restoreFromBackupJSON` mantiene la comprobación de `utils.save` ya existente.
5. No se toca el merge ni la resolución de conflictos.

**Tests de control:**

- `weeks: {}` → error.
- Backup con todas las semanas inválidas → error.
- Backup con una válida y una inválida → importa la válida y reporta `skipped_weeks`.
- `week_id: "__proto__"` → rechazado.
- Semana normal con ID `week_1` → sin cambios.
- `doImport` no considera existente una clave del prototipo.
- Replace con backup vacío no llama a `utils.save`.

**Gate:**

```bash
node tests/test_data_integrity.mjs
node tests/test_preview_import.mjs
npm run verify
```

**Rollback:** revertir I5. La app sigue importando backups válidos como antes.

---

### Fase I6 — Cierre, verificación y documentación

**Objetivo:** dejar el bloque cerrado, medido y documentado.

**Duración:** 0,5 día.

**Trabajo:**

1. Ejecutar:
   ```bash
   npm run build
   npm run verify
   npm run perf
   ```
2. Revisar bundle:
   - objetivo: incremento ≤ 6 KB min y ≤ 2 KB gzip;
   - total gzip ≤ 61 000 B.
3. Revisar `git diff --stat`: solo archivos previstos.
4. Actualizar:
   - `status.md`
   - `PLAN-IMPLEMENTACION-2026-10.md` (nuevo bloque o referencia)
   - `CHANGELOG.md`
   - este documento (estado final)
5. QA manual descrito en §10.

**Gate final:**

- [ ] `npm run verify` exit 0.
- [ ] `npm run perf` sin regresión > 20 %.
- [ ] Bundle dentro del presupuesto.
- [ ] Sin `unhandledrejection` en los flujos probados.
- [ ] Semana y backup con BOM/fences/prosa importan.
- [ ] Backup vacío no borra datos.
- [ ] Feedback correcto en backup.
- [ ] Documentación actualizada.

---

## 6. Matriz de tests

| Caso | Entrada | Resultado esperado | Suite |
|---|---|---|---|
| JSON puro semana | `{"week_ref":...}` | Igual que hoy | `test_import_payload` |
| BOM semana | `\uFEFF{...}` | Importa | `test_import_payload` |
| Fence semana | ` ```json ... ``` ` | Importa | `test_import_payload` |
| Prosa semana | texto + JSON + texto | Importa | `test_preview_import` |
| Llaves en string | `{"notes":"{no}"}` | No corta mal | `test_import_payload` |
| Doble encoding | `"{\"week_ref\":...}"` | Importa | `test_import_payload` |
| Vacío | `""` | Error claro | `test_import_payload` |
| Sin JSON | `"hola"` | Error claro | `test_import_payload` |
| Backup BOM | `\uFEFF{...}` | Restaura | `test_data_integrity` |
| Backup fence | ` ```json ... ``` ` | Restaura | `test_data_integrity` |
| Backup vacío | `{"weeks":{}}` | Rechazado | `test_data_integrity` |
| Backup en semana | backup JSON | Error “usa Backups” | `test_preview_import` |
| Semana en backup | week JSON | Error “usa Importar plan” | `test_data_integrity` |
| `__proto__` | `week_id` reservado | Rechazado | `test_data_integrity` |
| Archivo válido | `.json` | Carga y limpia input | `test_file_input` |
| Archivo vacío | `""` | Error | `test_file_input` |
| Error lector | `fail: true` | `{ ok:false }`, sin reject | `test_file_input` |
| Modal cerrado | textarea `null` | No lanza | `test_file_input` |
| Lectura antigua | dos lecturas | Solo la última escribe | `test_file_input` |
| Portapapeles semana | texto | Toast “Importar” | `test_clipboard_import` |
| Portapapeles backup | texto | Toast “Fusionar o Sobrescribir” | `test_clipboard_import` |
| Portapapeles vacío | `""` | Guía long-press | `test_clipboard_import` |
| Portapapeles no disponible | sin API | Guía long-press | `test_clipboard_import` |
| Portapapeles timeout | promesa colgada | Guía long-press | `test_clipboard_import` |

---

## 7. Riesgos y mitigaciones

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| El extractor balanceado corta mal un JSON con llaves en strings | Media | Alto | Scanner con estado `inString`/`escape`; test explícito |
| La prosa contiene `{` antes del JSON | Media | Medio | Probar candidatos balanceados; máximo 20 |
| Archivo grande bloquea la UI | Baja | Medio | Límite 5/10 MB; parseo solo al importar |
| El cambio de rechazo a resultado rompe tests | Alta | Bajo | Actualizar solo `test_file_input`; documentar contrato |
| El cierre de modal deja un `FileReader` vivo | Media | Medio | `activeImportReader` + `abort()` + token |
| Backup solo de temporadas deja de restaurarse | Baja | Medio | Decisión explícita: exigir al menos una semana |
| `navigator.clipboard` no funciona en Capacitor | Media | Medio | Fallback long-press; no añadir plugin sin QA |
| El picker de Android no abre por `opacity: 0` | Baja | Medio | QA; si falla, cambiar a `<label for>` en tarea aparte |
| Aumento de bundle | Baja | Bajo | Presupuesto ≤ 6 KB min / ≤ 2 KB gzip |
| Cambio accidental en exportación | Baja | Alto | No tocar `exportToJSON`/CSV; tests existentes |

---

## 8. Definición de Done global

- [ ] Todos los objetivos OI-01…OI-10 cumplidos.
- [ ] Tests nuevos y los 30 existentes en verde.
- [ ] `npm run verify` exit 0.
- [ ] `npm run perf` dentro de umbral.
- [ ] Bundle dentro del presupuesto.
- [ ] Sin cambios de esquema ni migraciones.
- [ ] Sin dependencias nuevas.
- [ ] `www/dist/app.js` reconstruido.
- [ ] `status.md`, plan y CHANGELOG actualizados.
- [ ] QA manual en Android completado.
- [ ] Un commit por fase, con mensaje claro.
- [ ] Árbol de trabajo limpio al final.

---

## 9. Estrategia de commits

Cada fase es un commit atómico. No se hace push hasta que todo el bloque esté verde.

```text
test(import): contrato de parser tolerante y lectura robusta
feat(import): parser único con BOM, fences y prosa
feat(import): detección de tipo y errores de ruta
fix(import): lectura de archivos sin rechazos ni carreras
fix(import): portapapeles unificado y feedback correcto
fix(import): guardas contra backups vacíos y claves reservadas
docs(import): plan, estado y changelog
```

Si una fase falla:

```bash
git revert <commit-de-la-fase>
```

Las fases anteriores permanecen.

---

## 10. QA manual

### Semana

1. Pegar JSON limpio → preview.
2. Pegar JSON con BOM → preview.
3. Pegar JSON con fences → preview.
4. Pegar JSON con texto alrededor → preview.
5. Seleccionar archivo con BOM → preview.
6. Seleccionar archivo con fences → preview.
7. Seleccionar archivo vacío → error.
8. Seleccionar el mismo archivo dos veces → funciona.
9. Cerrar el modal mientras carga un archivo → no crash.
10. Pegar backup en modal de semana → error que indica Backups.

### Backup

1. Pegar backup limpio → Fusionar / Sobrescribir.
2. Pegar backup con BOM → funciona.
3. Pegar backup con fences → funciona.
4. Pegar backup vacío → error, no borra.
5. Pegar semana en modal de backup → error que indica Importar plan.
6. Seleccionar archivo de backup → funciona.
7. Cerrar modal mientras carga → no crash.

### Android

1. Abrir picker desde el botón de archivo.
2. Seleccionar un `.json` desde Descargas y desde Drive.
3. Probar portapapeles con el botón.
4. Probar long-press → Pegar.
5. Comprobar que el teclado no tapa el textarea.
6. Comprobar que el toast de backup dice “Fusionar o Sobrescribir”.

---

## 11. Presupuesto de rendimiento y tamaño

| Métrica | Límite |
|---|---|
| `npm run perf` render | < 500 ms (sin cambio) |
| `npm run perf` save | < 50 ms (sin cambio) |
| `npm run perf` analytics | < 200 ms (sin cambio) |
| Incremento bundle min | ≤ 6 KB |
| Incremento bundle gzip | ≤ 2 KB |
| Bundle total gzip | ≤ 61 000 B |
| Parseo de importación | O(n), sin recorrido cuadrático |

El parser solo se ejecuta al importar, nunca en render, guardado o analítica.

---

## 12. Decisiones cerradas y pendientes

### Cerradas

- **D-01:** Un solo parser puro en `importPayload.js`.
- **D-02:** JSON puro se parsea primero; la tolerancia solo actúa si falla.
- **D-03:** No se añaden dependencias.
- **D-04:** No se cambia el esquema ni la exportación.
- **D-05:** Backup sin semanas se rechaza.
- **D-06:** Feedback de backup dice “Fusionar o Sobrescribir”.
- **D-07:** La sesión/día se detecta pero no se importa en este bloque.
- **D-08:** No se añade plugin de portapapeles sin QA en dispositivo.
- **D-09:** No se cambia el markup del file input salvo fallo confirmado del picker.

### Pendientes de confirmar contigo

- **P-01:** ¿Mostrar un aviso no bloqueante cuando el parser tenga que quitar BOM/fences/prosa, o mantenerlo silencioso? Recomendación: silencioso en UI, log solo en consola, para no añadir complejidad.
- **P-02:** ¿Rechazar un backup que solo tenga temporadas, o permitirlo en modo merge? Recomendación: rechazarlo para evitar restauraciones incompletas.
- **P-03:** ¿Migrar también el extractor de `ai.js` al parser compartido en este bloque? Recomendación: no; dejarlo para una tarea posterior con su propio test.

---

## 13. Orden de ejecución resumido

```text
I0  Baseline + tests rojos
I1  Parser único
I2  Tipo + errores de ruta
I3  Archivos
I4  Portapapeles
I5  Seguridad de backups
I6  Verify + bundle + docs + QA
```

**Esfuerzo total estimado:** 3–4 días de implementación y verificación.

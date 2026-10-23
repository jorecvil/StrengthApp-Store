# Migración de datos v3 → v4

**Fecha:** 2026-10-23  
**Alcance:** app web y Android (Capacitor), base local `localStorage`.  
**Cambio:** `schema_version` 3 → 4, aditivo. No se eliminan semanas, sesiones, ejercicios, series ni temporadas.

> Esta nota acompaña a la versión 1.1.0. Léela antes de actualizar si tienes datos que quieras conservar. La app no envía nada a ningún servidor: la migración ocurre en el dispositivo.

---

## 1. Qué cambia

### 1.1 Catálogos personalizados

Se añade `db.catalogs`:

```json
{
  "schema_version": 4,
  "catalogs": {
    "exercises": {},
    "machines": {}
  }
}
```

- Los catálogos base (`EXERCISE_CATALOG` y `MACHINE_CATALOG`) siguen en código.
- `catalogs.exercises` y `catalogs.machines` guardan solo las entradas creadas por el usuario.
- Los IDs personalizados son estables: `custom_<nombre_normalizado>`.
- Un nombre normalizado duplicado reutiliza la entrada existente; no se crean duplicados.
- Los catálogos viajan en los backups JSON y se fusionan por `modified_at`, sin pisar los IDs base.

### 1.2 Identidad de variante

Una variante ya no se identifica por un `machine_id` físico, sino por:

```text
ejercicio canónico + tipo de máquina normalizado
```

Ejemplos:

| Datos guardados | Clave de variante |
|---|---|
| `press_pecho` + `General` | `press_pecho` |
| `press_pecho` + `Sin máquina` | `press_pecho` |
| `press_pecho` + vacío | `press_pecho` |
| `press_pecho` + `Ad-hoc` | `press_pecho-sin_asignar` |
| `press_pecho` + `Hammer Strength` | `press_pecho-hammer_strength` |
| `press_pecho` + `Pure Strength` | `press_pecho-pure_strength` |

Consecuencias:

- Dos máquinas distintas **no comparten** récord, e1RM, tendencia, tonelaje ni comparación de RIR.
- “General”, vacío y “Sin máquina” son la misma variante.
- “Ad-hoc” se muestra como **Máquina sin asignar**. No se adivina la máquina.
- Los ejercicios manuales antiguos con `machine_name: "Ad-hoc"` aparecen como “Máquina sin asignar” y se pueden corregir a mano desde la edición del ejercicio.

### 1.3 Temporadas

Las claves antiguas de `priority_exercise_keys` se normalizan:

- `press_pecho-general` → `press_pecho`
- `press_pecho-maquina` → `press_pecho-machine`
- `press_pecho-ad_hoc` → `press_pecho-sin_asignar`
- Las claves desconocidas se conservan, no se borran.

Revisa las prioridades de tus temporadas después de actualizar. Si una temporada tenía dos variantes que ahora colapsan en una, la app conserva una sola prioridad normalizada.

---

## 2. Copia previa obligatoria

Antes de persistir v4, la app intenta guardar una copia del blob v3:

```text
<STORE_KEY>__pre_v4
```

Reglas:

1. Si la copia previa falla, **la migración se cancela** y se sigue usando v3.
2. Si la copia previa funciona pero falla la escritura de v4, los datos v3 quedan intactos.
3. La migración es idempotente: una segunda carga no vuelve a reescribir ni a remapear.
4. La copia `__pre_v4` no aparece en la lista normal de backups; es una red de seguridad técnica.

Aun así, **exporta un backup manual antes de actualizar**:

1. Abre la app.
2. Ve a **Backups**.
3. Exporta el JSON y guárdalo fuera del dispositivo.

Los backups v3 se pueden importar en v4: se les añade `catalogs` vacío y se normalizan sus claves. Los backups v4 conservan los catálogos personalizados.

---

## 3. Compatibilidad

| Escenario | Resultado |
|---|---|
| v3 → v4 en el mismo dispositivo | Migración automática, con copia `__pre_v4` |
| Backup v3 importado en v4 | Aceptado; catálogos vacíos |
| Backup v4 importado en v4 | Aceptado; conserva catálogos |
| Backup v4 importado en una app v3 | No soportado; v3 ignora `catalogs` y puede interpretar distinto las variantes |
| Exportación de semana | Sin cambios de formato |
| Exportación/importación de día | Nuevo `payload_type: "session"`; no modifica la semana de origen |
| Backup vacío | Rechazado; no borra la base |

No se recomienda volver a una versión anterior después de escribir v4. Si necesitas hacerlo, exporta primero y restaura solo con ayuda del propietario.

---

## 4. Qué revisar después de migrar

1. **Estadísticas:** las variantes con máquinas distintas ahora aparecen separadas. Es el comportamiento correcto, aunque los totales históricos de una variante puedan bajar.
2. **Récords:** cada variante tiene su propio récord. Un récord antiguo de “General” no se atribuye a una máquina concreta.
3. **Ad-hoc:** los ejercicios sin máquina asignada muestran “Máquina sin asignar”. Corrígelos desde la edición del ejercicio; las series no se reescriben.
4. **Temporadas:** revisa las prioridades remapeadas.
5. **Catálogos:** los ejercicios y máquinas creados a mano deben seguir disponibles al crear un ejercicio nuevo.
6. **Backups:** exporta uno nuevo después de la migración; el backup v3 queda como histórico.

---

## 5. Rollback y recuperación

- **Copia automática:** el blob v3 queda en `<STORE_KEY>__pre_v4`. No lo borres hasta validar la migración.
- **Backup manual:** restaura el JSON exportado antes de actualizar.
- **Si la app no arranca:** no borres datos. Recupera el backup en una instalación limpia o usa las herramientas de desarrollo del navegador/WebView para extraer `localStorage`.
- **No existe rollback automático de la UI.** La migración es aditiva, pero una versión v3 no entiende los catálogos v4.

---

## 6. Evidencia de pruebas

| Suite | Cobertura |
|---|---|
| `tests/test_schema_v4.mjs` (9/9) | Migración, copia previa, idempotencia, fallo de cuota, catálogos, backup v3/v4, merge |
| `tests/test_variant_identity.mjs` | General/vacío/Sin máquina, Ad-hoc, máquinas distintas, claves normalizadas |
| `tests/test_exercise_catalog.mjs` (13/13) | Alta manual, reutilización, IDs custom, duplicados, corrección de Ad-hoc |
| `tests/test_seasons.mjs` | Remapeo de prioridades |
| `tests/test_data_integrity.mjs` | Backup vacío, claves reservadas, restauración y cuota |

La migración se ha probado con un fixture v3 que reproduce la estructura real de la base. **No hay un backup real del propietario dentro del repositorio** por privacidad; la validación con datos reales en dispositivo queda en la QA manual (T-02/Android).

---

## 7. Limitaciones conocidas

- No hay `machine_id` físico: la identidad es una clave textual normalizada. Dos nombres que normalicen igual se consideran la misma máquina.
- Cambiar la máquina de un ejercicio cambia su variante estadística, pero **no reescribe las series históricas**. Es deliberado: no se inventa historia.
- Los catálogos personalizados no se pueden editar/borrar todavía desde una pantalla dedicada; se crean al vuelo y se reutilizan.
- La migración no toca `merge.js` salvo la fusión aditiva de catálogos.

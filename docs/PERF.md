# Rendimiento

Guía corta para no romper por accidente las decisiones de rendimiento tomadas
en la revisión de código. Medir siempre con `npm run perf`.

## Umbrales

`scripts/perf.mjs` falla (exit 1) si:

| Métrica | Umbral |
| --- | --- |
| `render` medio | < 500 ms |
| `save` medio | < 50 ms |

El benchmark siembra 30 semanas × 3 sesiones × 6 ejercicios × 4 series
(540 ejercicios) y rota `home → history → analytics` para que también se
mida la vista de analítica.

### Referencia (23 oct 2026, Node 26.9, sin dispositivo físico)

| Operación | avg | p95 | max | wall/op |
| --- | --- | --- | --- | --- |
| `render` | 0,37 ms | 0,79 ms | 5,99 ms | 0,38 ms |
| `save` | 1,19 ms | 1,62 ms | 1,82 ms | 1,20 ms |
| `analytics.observations` | 0,26 ms | 0,00 ms | 26,04 ms | 0,26 ms |

> Medición anterior (22 oct 2026): render 0,35 ms · save 1,21 ms · analytics 0,12 ms.
> Última ejecución F8 (23 oct 2026): render 0,37 ms · save 1,19 ms · analytics 0,26 ms. La variación entre ejecuciones es ruido.
> La variación es ruido de la máquina; ambos conjuntos están muy por debajo de los umbrales.
>
> **Bundle:** 276 464 B min / 70 143 B gzip -9. El presupuesto original de 62 000 B gzip no se cumple; la excepción está documentada en `PLAN-COMPLETO-2026-10.md` §11.1.

## Contratos que no se deben romper

### 1. `db.modified_at` en `ui.buildRenderKey`

`www/js/ui.js` (`buildRenderKey`) incluye `db?.modified_at || ''`.

**No se puede quitar.** Es la única señal de "los datos cambiaron" que llega
al dispatcher de repintado: `utils.save()` reescribe `modified_at` en cada
persistencia, y si deja de estar en la clave, un guardado correcto no repinta
y la pantalla se queda congelada con datos viejos.

Si algún día se optimiza el repintado, hay que sustituirlo por otra señal
igual de fiable (p. ej. un contador de mutaciones incrementado en `setState`),
nunca por eliminarlo.

### 2. Caché del bundle de analítica (`analyticsCache` en `ui.js`)

`renderAnalytics` cachea los cálculos caros (`summarize`, `movingTrend`,
`weeklyLoad`, `intensityDistribution`, `comparableRir`, `seasons.summary`)
bajo la clave:

```
identidad de `db`  +  `db.modified_at`  +  `${state.analyticsPeriod}|${selected}`
```

Invalidación: `utils.save()` reescribe `modified_at` en cada persistencia (es
la misma señal que usa `buildIndex`), y cambiar periodo o variante cambia la
clave. Se comprueba identidad **y** `modified_at` porque hay caminos que
mutan el objeto `db` en el sitio.

**Qué NO debe entrar en la clave:** `state.analyticsObsPage` (sólo pagina el
histórico ya calculado, es justo lo que queremos que no recalcule) ni el tema.

**Qué SÍ debe entrar** si se añade: cualquier campo de estado que altere el
contenido de las tarjetas de analítica.

### 3. Caché del índice (`buildIndex` en `analytics.js`)

Se invalida por par `(db, db.modified_at)`. Igual que el punto anterior:
`modified_at` es el eje de toda la invalidación.

### 4. `analytics.getExerciseCardSummary`

Sustituye a `getBest1RM` + `getExerciseHistory` en las tarjetas de historial
para no copiar ni invertir un array por tarjeta (20 × n por pintado).
`observationsByKey` está ordenado ascendente: el **último** elemento es el más
reciente. Si cambia el orden, hay que actualizar el acceso `arr[arr.length - 1]`.

## Cambios aplicados en la revisión

| ID | Cambio | Efecto medido |
| --- | --- | --- |
| E.1 | `y()` del gráfico de rendimiento calcula min/max una vez | antes era O(n²) sobre las exposiciones |
| E.3 | Caché del bundle de analítica | render total 72.9 → 38.0 ms en el benchmark (≈ 4× en la vista de analítica) |
| E.4 | `getExerciseCardSummary` sin copias | elimina 20 copias de array por pintado de historial |
| E.5 | `normalizeEquipmentCsv` con `Map` en vez de recorrer `MACHINE_CATALOG` | importaciones grandes dejan de hacer O(ejercicios × máquinas) |
| E.7 | Esta documentación | — |
| E.8 | `transition: all` → propiedades concretas en `button` | menos propiedades comprobadas por frame |

## Descartes justificados

Estos ítems aparecían en el plan y **no se aplicaron** a propósito:

- **E.2 — `comparableRir`: agrupar con `Map`.** El coste real es
  `O(n × g)` con `g` ≈ 10-40 grupos de carga (sub-milisegundo incluso con
  miles de series). Cualquier reescritura por claves cambiaría la semántica de
  "primera coincidencia dentro del ±2,5 %" y pasaría a ser una optimización
  especulativa con riesgo de regresión.
- **E.6 — estimar bytes con `TextEncoder`.** `localStorage` se cotiza en
  unidades UTF-16, así que `length * 2` es la aproximación estándar y correcta.
  `TextEncoder.encode()` además **asigna un `Uint8Array` del tamaño completo**
  en cada guardado, lo que sería más caro que lo que ahorra.
- **B.8 — mezcla a nivel de serie en `merge.js` (`pickLatest`).** Diferido a
  post-lanzamiento: necesita tests amplios y no es un fallo de rendimiento.

## Cómo medir un cambio

```bash
npm run perf          # benchmark completo (falla si rompe umbrales)
npm run verify        # build + lint + 40 suites de tests
```

Si tocas `renderAnalytics`, compara con y sin la caché forzando el miss:

```js
analyticsCache = { db: null, key: null, value: null }; // sólo para medir
```

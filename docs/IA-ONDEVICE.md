# IA on-device — Strength Tracker

> Cómo la app usará Gemini Nano en el dispositivo (Pixel 11 Pro y compatibles) sin salir de la red.
> Plan general: [`PLAN_MEJORAS.md`](../PLAN_MEJORAS.md) → Fase 3.

---

## 1. Por qué on-device

| Beneficio | Detalle |
|---|---|
| Privacidad | El historial de entrenamiento nunca sale del móvil (AICore: sin logs de prompts) |
| Offline | Funciona en el gimnasio sin cobertura |
| Coste | Cero coste por inferencia |
| Latencia | Inferencia local sobre NPU/TPU del dispositivo |

**Filosofía de la app:** la IA es un **complemento opcional**. Sin soporte, todo el flujo actual (copy/paste a ChatGPT/Claude) sigue funcionando igual.

---

## 2. Stack técnico

```
Strength Tracker (JS)
    │  @capacitor/local-llm  ← plugin CapacitorLabs (experimental)
    ▼
ML Kit GenAI Prompt API (Kotlin)
    ▼
AICore (servicio de sistema Android)
    ▼
Gemini Nano (modelo compartido del dispositivo)
```

### Dependencias

```bash
npm i @capacitor/local-llm
npx cap sync android
```

`android/variables.gradle`:
```gradle
minSdkVersion = 28   // Android 9+ (requisito del plugin; hoy es 24)
```

### API JS (módulo `www/js/ai.js` futuro)

```js
import { LocalLLM } from '@capacitor/local-llm';

// ¿Hay IA disponible en este dispositivo?
const { status } = await LocalLLM.systemAvailability();
// status: 'available' | 'downloading' | 'unavailable' ...

// Inferencia
const { text } = await LocalLLM.prompt({
  prompt: '...',
  systemInstruction: LOCAL_LLM_SYSTEM,
  maximumOutputTokens: 256   // clamp duro de ML Kit: 1–256
});
```

---

## 3. Límites conocidos (importante)

| Límite | Implicación para Strength Tracker |
|---|---|
| **`maximumOutputTokens` 1–256** | Un plan semanal completo **no cabe** en una llamada → generar **sesión a sesión** o por bloques de 4–6 ejercicios |
| Solo foreground | No generar si la app está en segundo plano |
| Multi-turn in-memory | El contexto no persiste entre reinicios de la app |
| Dispositivo físico | Emuladores Android **no** soportan Gemini Nano |
| Plugin experimental | `@capacitor/local-llm` es CapacitorLabs: fijar versión, try/catch obligatorio |
| Bootloader desbloqueado | AICore puede no estar disponible |

### Estrategia ante el límite de 256 tokens

1. **F1–F4 (salida corta):** números, ids canónicos, 1–2 frases. Cabe de sobra.
2. **F5 (rutina completa):** loop por sesión:
   - `for (session of plan) { json = prompt(session_i); validate(json); }`
   - JSON mínimo por ejercicio: `exercise_id`, `name`, `pattern`, `set_plan`
   - Ensamblar la semana y pasar por `validate.sanitizeWeekObject` **antes** de importar
   - Si aun así no cabe, dividir en bloques de 4 ejercicios

---

## 4. Features (Fase 3)

| # | Feature | Input | Output | UI |
|---|---|---|---|---|
| F1 | Sugerencia de carga | Últimas series + RIR objetivo | `"45"` o `"42.5"` | Botón ✨ junto a Kg |
| F2 | Canonicalizador | `"curl martillo"` | `curl_martillo` | Al añadir ejercicio extra |
| F3 | Recomendaciones | id + objetivo | 1–2 frases | Botón ✨ en editor |
| F4 | Insights semana | Tonelaje, RIR, deltas | Párrafo | Card post-sesión |
| F5 | Generar rutina | Prompt + 1 sesión | JSON sesión | Botón “Generar con IA” + preview |

**Red de seguridad (siempre):** `validate.json` → `sanitizeWeekObject` → `normalizeExerciseId` + `normalizeEquipmentCsv` del catálogo canónico. La IA **nunca** escribe directamente en la DB.

---

## 5. Prompt on-device

El `LLM_PROMPT_TEMPLATE` actual (en `config.js`, ~200 líneas) es demasiado largo para Nano. Se creará `LOCAL_LLM_SYSTEM` compacto:

- Delimitadores `##` (recomendado por Google para Nano)
- 1–2 ejemplos few-shot
- Salida **solo JSON**, sin explicaciones
- Instrucción de longitud mínima

El prompt largo se mantiene intacto para el flujo manual externo (ChatGPT/Claude).

---

## 6. Matriz de soporte (orientativa)

| Dispositivo | Gemini Nano (AICore) | Notas |
|---|---|---|
| Pixel 11 / 11 Pro / Pro XL / Pro Fold | ✅ | Objetivo principal |
| Pixel 10 / 10 Pro / Pro XL / Fold | ✅ | |
| Pixel 9 / 9 Pro / Pro XL / Fold | ✅ | Origen de AICore |
| Galaxy S25 / S25+ / S25 Ultra | ⚠️ | Depende de implementación OEM |
| Otros con chip compatible | ⚠️ | Verificar `systemAvailability()` |
| Android < 9 o sin AICore | ❌ | Fallback clipboard |
| Emulador | ❌ | Hardware físico requerido |

La app **no** prometerá IA en la ficha de Play sin comprobar `systemAvailability()` en runtime.

---

## 7. UX de disponibilidad

| Estado `systemAvailability` | Qué ve el usuario |
|---|---|
| `available` | Badge “✨ IA local” activo; botones ✨ visibles |
| `downloading` | “IA descargándose…” (retry automático al terminar) |
| `unavailable` / error | “IA no disponible en este dispositivo” + flujo de copiar prompt siempre accesible |

Regla de oro: **un fallo de IA nunca bloquea** registrar una serie ni importar un JSON.

---

## 8. Privacidad

- Todo el procesamiento es **on-device** (AICore: Private Compute Core, sin acceso directo a internet del servicio).
- No se envían prompts ni respuestas a servidores de la app.
- Añadir a `docs/privacy.md` y `play-assets/PRIVACY.md`:

> «Opcionalmente, en dispositivos compatibles, la app puede usar el modelo de IA del sistema (Gemini Nano) para sugerencias locales. Estas operaciones se ejecutan úsin conexión y sus datos no se transmiten por la red.»

---

## 9. Criterios de aceptación (Fase 3)

- [ ] En Pixel 11 Pro: F1–F3 funcionan con el avión activado *(pendiente de prueba en dispositivo físico)*
- [x] F5: JSON generado pasa `validate.json` al 100% o se descarta con mensaje claro
- [x] En dispositivo sin soporte: cero crashes, fallback visible
- [x] Tests de `ai.js` con mock de `LocalLLM` (`tests/test_ai_fallback.mjs`, 11 assertions)
- [x] Privacidad actualizada en ambos documentos

### Implementación

| Pieza | Archivo |
|---|---|
| Módulo IA (init/ask/F1–F5) | `www/js/ai.js` |
| Prompt compacto `LOCAL_LLM_SYSTEM` | `www/js/config.js` |
| Estado `aiSupported` / `aiStatus` | `www/js/data.js` |
| Badge, botones ✨, modal `ai_output` | `www/js/ui.js` |
| Acciones F1–F5 + preview de import | `www/js/actions.js` |
| Canonicalizador al añadir ejercicio | `www/js/logic.js` |

**Detalles de seguridad implementados**
- El proxy nativo de Capacitor es *thenable*: `ai.js` lo envuelve en un objeto plano para evitar `LocalLLM.then() is not implemented`.
- Toda función de alto nivel (`suggestLoad`, `canonicalize`, `recommend`, `insight`, `generateSession`) devuelve `{ok,value,error}` y **nunca rechaza**.
- `ai.ask` solo corre en primer plano (`document.visibilityState !== 'hidden'`), con timeout de 45 s y `maximumOutputTokens` clampado a 1–256.
- F5: cada sesión se arma en una llamada, el conjunto pasa por `validate.json` y luego por el preview de importación existente.

---

## 10. Rollback

Si el plugin experimental da problemas en release:

1. `npm uninstall @capacitor/local-llm && npx cap sync`
2. `state.aiSupported = false` forzado en `ai.js`
3. El flujo de copy/paste (actual) queda como única vía
4. Sin cambios de datos ni migraciones: es un corte limpio

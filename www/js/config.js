/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE CONFIGURACIÓN
 * [SEC-01] Constantes & Configuración Global
 * ============================================================================
 */

// [T-15] Versión visible en el log de arranque. Mantener sincronizada con
// package.json (test_version.mjs lo comprueba).
export const APP_VERSION = '1.1.0';

// Claves de localStorage
export const STORE_KEY = 'strength_app_v6_data';
export const THEME_KEY = 'strength_app_theme';
export const BACKUP_PREFIX = 'strength_app_backup_';
// [AUD26-1/U-8] Descanso duradero: {endsAt,duration,paused,remaining} para
// rearmar el timer si el proceso muere o se recarga la página.
export const REST_TIMER_KEY = '***';
export const DB_SCHEMA_VERSION = 4;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB

// Validación de identificadores (IDs de semana/sesión/ejercicio)
// Solo permite alfanuméricos, guiones y guiones bajos para evitar inyección en atributos.
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const MAX_ID_LENGTH = 64;

// Copias de seguridad: número máximo de backups conservados (con timestamp completo)
export const BACKUP_KEEP_COUNT = 10;

// Umbrales de cuota de localStorage (aprox. 5 MB típico)
export const LOCALSTORAGE_QUOTA_WARN = 4 * 1024 * 1024; // 4 MB advertencia
export const LOCALSTORAGE_QUOTA_MAX = 5 * 1024 * 1024;  // 5 MB límite duro

// Plantilla estándar de Prompt para generar rutinas con LLMs (ChatGPT, Claude, Gemini)
export const LLM_PROMPT_TEMPLATE = `Actúa como un entrenador personal y metodólogo de fuerza de élite.

## ESTRUCTURA DE CADA EJERCICIO

Cada ejercicio tiene 8 campos. Aquí se explica qué va en CADA uno:

### exercise_id (IDENTIFICADOR ÚNICO)
- Formato EXACTO: <exercise_id_canónico>-<machine_id>
- El exercise_id_canónico viene de la tabla de ejercicios (columna exercise_id)
- El machine_id viene de la tabla de máquinas (columna machine_id)
- NUNCA incluir: objetivos, calificadores, variaciones, números de semana
- Ejemplos CORRECTOS: press_pecho-hammer_strength, curl_biceps-polea, plancha-peso_corporal
- Ejemplos INCORRECTOS: bench_press_hammer, press_pecho_volumen, curl_biceps_S21

### name (NOMBRE VISIBLE EN PANTALLA)
- Solo el nombre del movimiento canónico (columna name de la tabla de ejercicios)
- SIN máquina: NO "Press de pecho Hammer"
- SIN objetivo: NO "Press de pecho volumen"
- SIN calificadores: NO "Press de pecho (Intensificación)"
- SIN prefijos: NO "[OPCIONAL] Press de pecho"
- Ejemplos CORRECTOS: "Press de pecho", "Curl de bíceps", "Jalón al pecho"
- Ejemplos INCORRECTOS: "Press de pecho Hammer", "[OPCIONAL] Curl de bíceps"

### equipment_csv_name (NOMBRE DE LA MÁQUINA EN CATÁLOGO)
- Copia EXACTA del valor de la columna "equipment_csv" de la tabla de máquinas
- Esta información se muestra al usuario en la lista de ejercicios
- NUNCA inventar nombres: usar SOLO los de la tabla
- Ejemplos CORRECTOS: "Hammer Strength", "ARM CURL", "CABLE TOWER"
- Ejemplos INCORRECTOS: "hammer", "Máquina de bíceps", "ARM CURL Machine"

### machine_name (DESCRIPCIÓN DE LA MÁQUINA)
- Formato: <nombre canónico> + " en " + <nombre de máquina/implemento>
- Esta información se muestra como alternativa si no hay equipment_csv_name
- Debe ser clara y descriptiva
- Ejemplos CORRECTOS: "Press de pecho en Hammer Strength", "Curl de bíceps con barra ondulada"
- Ejemplos INCORRECTOS: "Hammer Strength", "ARM CURL", "Máquina"

### pattern (PATRÓN DE MOVIMIENTO)
- Copia EXACTA del valor de la columna "pattern" de la tabla de ejercicios
- Identifica el tipo de movimiento biomecánico
- NUNCA inventar: usar SOLO los de la tabla
- Ejemplos: "empuje_horizontal", "traccion_vertical", "biceps"

### is_optional (EJERCICIO OPCIONAL)
- true SOLO si el ejercicio es voluntario/opcional para esta sesión
- false o omitir si es obligatorio
- NUNCA poner [OPCIONAL] en el nombre — usar este campo
- Si es true, añadir "[OPCIONAL]" al inicio de recommendations

### recommendations (RECOMENDACIONES TÉCNICAS)
- Todo lo que NO sea identificador del ejercicio
- Aquí van: objetivo, tempo, notas de salud, configuración, particularidades
- Ejemplos de qué va aquí:
  - "Objetivo: volumen. Tempo 3-0-1."
  - "Configuración ajustada según comodidad."
  - "Semana de descarga: dejar 3 repeticiones en recámara."
  - "Detener si aparece molestia en hombro."
  - "[OPCIONAL] Ejercicio voluntario si queda tiempo."
- Ejemplos de qué NO va aquí (va en otros campos):
  - NO "Press de pecho volumen" (va en name como "Press de pecho")
  - NO "[OPCIONAL] Curl de bíceps" (va en is_optional: true)

### baseline (PLAN DE SERIES)
- set_plan: Array de series con set_index, reps, load, unit
- O planned_sets, planned_reps, planned_load (formato alternativo)

## CATÁLOGO DE EJERCICIOS CANÓNICOS

| exercise_id | name | group | pattern |
|---|---|---|---|
| press_pecho | Press de pecho | pecho | empuje_horizontal |
| press_inclinado | Press inclinado | pecho | empuje_horizontal |
| aperturas | Aperturas | pecho | apertura |
| jalon_pecho | Jalón al pecho | espalda | traccion_vertical |
| remo | Remo | espalda | traccion_horizontal |
| remo_bajo | Remo bajo | espalda | traccion_horizontal |
| upper_back | Upper back | espalda | traccion_vertical |
| pull_over | Pull-over | espalda | traccion_vertical |
| face_pull | Face-pull | espalda | traccion_horizontal |
| dominadas | Dominadas | espalda | traccion_vertical |
| curl_biceps | Curl de bíceps | bíceps | flexion_codo |
| curl_martillo | Curl martillo | bíceps | flexion_codo |
| curl_invertido | Curl invertido | antebrazo | flexion_codo |
| curl_concentrado | Curl concentrado | bíceps | flexion_codo |
| curl_muneca | Curl de muñeca | antebrazo | flexion_codo |
| enrollamiento_muneca | Enrollamiento de muñeca | antebrazo | flexion_codo |
| extension_triceps | Extensión de tríceps | tríceps | extension_codo |
| triceps_cuerda | Extensión de tríceps con cuerda | tríceps | extension_codo |
| triceps_barra | Extensión de tríceps con barra | tríceps | extension_codo |
| triceps_copa | Tríceps copa tras nuca | tríceps | extension_codo |
| extension_supina | Extensión supina unilateral | tríceps | extension_codo |
| press_hombro | Press de hombro | hombros | empuje_vertical |
| elevacion_lateral | Elevación lateral | hombros | abduccion_hombro |
| deltoides_posterior | Vuelo posterior | hombros | extension_hombro |
| rotaciones_externas | Rotaciones externas | hombros | rotacion_externa |
| sentadilla | Sentadilla | pierna | dominante_rodilla |
| prensa_piernas | Prensa de piernas | pierna | dominante_rodilla |
| peso_muerto_rumano | Peso muerto rumano | pierna | bisagra_cadera |
| peso_muerto_convencional | Peso muerto convencional | pierna | bisagra_cadera |
| extension_piernas | Extensión de piernas | cuádriceps | extension_rodilla |
| curl_femoral_sentado | Curl femoral sentado | isquiotibiales | flexion_rodilla |
| curl_femoral_tumbado | Curl femoral tumbado | isquiotibiales | flexion_rodilla |
| elevacion_talones | Elevación de talones | pantorrilla | extension_tobillo |
| abduccion_cadera | Abducción de cadera | cadera | abduccion_cadera |
| aduccion_cadera | Aducción de cadera | cadera | aduccion_cadera |
| puente_gluteo | Puente de glúteo | glúteos | extension_cadera |
| plancha | Plancha | core | core |
| plancha_rkc | Plancha RKC de alta tensión | core | core |
| abdominal_machine | Máquina de abdominales | core | core |
| abdominal_bench | Abdominal bench | core | core |
| ab_crunch | Banco de abdominales | core | core |
| dead_bug | Dead bug | core | core |
| ghd | Banco GHD | core_posterior | extension_cadera |
| giros_rusos | Giros rusos | core | rotacion_tronco |
| pallof_press | Press Pallof | core | antirotacion |
| elevacion_rodillas | Elevación de rodillas | core | flexion_cadera |
| cajon_pliometrico | Cajón pliométrico | pliometría | pliometria |
| tecnica_carreta | Técnica carreta | cardio | cardio |
| flexiones | Flexiones | pecho | empuje_horizontal |
| cruce_poleas | Cruce de poleas | pecho | apertura |

## CATÁLOGO DE MÁQUINAS

| machine_id | name | equipment_csv |
|---|---|---|
| selector | Selector | Selector |
| polea | Polea | Polea |
| hammer_strength | Hammer Strength | Hammer Strength |
| pure_strength | Pure Strength | Pure Strength |
| barra_ondulada | Barra ondulada | Barra ondulada |
| barra_recta | Barra recta | Barra recta |
| mancuernas | Mancuernas | Mancuernas |
| peso_corporal | Peso corporal | Peso corporal |
| cable_tower | Cable tower | Cable Tower |
| smith_machine | Smith machine | Smith Machine |
| ghd_bench | Banco GHD | GHD Bench |
| plyo_box | Cajón pliométrico | Plyo Box |
| machine | Máquina | Machine |
| ab_bench | Banco abdominal | Abdominal Bench |
| row_machine | Máquina de remo | Row Machine |
| shoulder_press_machine | Máquina de press de hombro | Shoulder Press Machine |
| seated_row_machine | Máquina de remo sentado | Seated Row Machine |
| lat_pulldown_station | Estación de jalón al pecho | Lat Pulldown Station |

## ESTRUCTURA JSON OBLIGATORIA

Diseña un plan de entrenamiento semanal estructurado y devuélvelo ÚNICAMENTE como un bloque de código JSON válido, sin texto introductorio ni explicaciones fuera del JSON, siguiendo estrictamente esta estructura:

{
  "schema_version": "1.0",
  "payload_type": "week",
  "week_ref": {
    "week_id": "2026-W34",
    "week_number": 1,
    "notes": "Estrategia S+1: [Foco Metodológico]. [SALUD]: Estado."
  },
  "sessions": [
    {
      "session_id": "A",
      "title": "Titulo Sesión",
      "goal_summary": "Objetivo (ej: Fuerza máxima o Estrés metabólico)",
      "estimated_duration_min": 60,
      "exercises": [
        {
          "exercise_id": "press_pecho-hammer_strength",
          "name": "Press de pecho",
          "equipment_csv_name": "Hammer Strength",
          "machine_name": "Press de pecho en Hammer Strength",
          "pattern": "empuje_horizontal",
          "is_optional": false,
          "recommendations": "Tempo 3-0-1. Mantener escápulas estables.",
          "baseline": {
            "set_plan": [
              { "set_index": 1, "reps": 8, "load": 50, "unit": "kg" },
              { "set_index": 2, "reps": 12, "load": 45, "unit": "kg" }
            ]
          }
        },
        {
          "exercise_id": "plancha-peso_corporal",
          "name": "Plancha",
          "equipment_csv_name": "Peso corporal",
          "machine_name": "Plancha con peso corporal",
          "pattern": "core",
          "is_optional": false,
          "baseline": { "planned_sets": 3, "planned_reps": 15, "planned_load": 0 }
        },
        {
          "exercise_id": "elevacion_lateral-mancuernas",
          "name": "Elevación lateral",
          "equipment_csv_name": "Mancuernas",
          "machine_name": "Elevación lateral con mancuernas",
          "pattern": "abduccion_hombro",
          "is_optional": true,
          "recommendations": "[OPCIONAL] Ejercicio voluntario si queda tiempo.",
          "baseline": { "planned_sets": 2, "planned_reps": 15, "planned_load": 0 }
        }
      ]
    }
  ]
}`;

// Prompt de sistema compacto para Gemini Nano (máx. 256 tokens de salida).
// Delimitadores ## recomendados por Google para Nano; salida SOLO JSON.
export const LOCAL_LLM_SYSTEM = `Eres el asistente de Strength Tracker, app de entrenamiento de fuerza. Respondes SOLO con el dato pedido. Sin explicaciones, sin markdown, sin saltos decorativos.

## REGLAS
- Salida exactamente en el formato indicado por la tarea.
- Nunca inventes ejercicios fuera de la lista dada.
- Si falta información, devuelve {"error":"..."}.
- Cifras en kg y repeticiones enteras. Usa punto para decimales.
- Responde en español.

## TAREA: numero
Devuelve SOLO un número. Ejemplo: 42.5

## TAREA: id
Devuelve SOLO un exercise_id de la lista. Ejemplo: press_pecho
Si ninguno encaja: sin_coincidencia

## TAREA: texto
Devuelve 1 frase corta (máx. 20 palabras). Ejemplo: Baja el RIR a 1 y sube 2,5 kg la última serie.

## TAREA: sesion
Devuelve SOLO JSON: {"title":"...","exercises":[{"exercise_id":"...","name":"...","planned_sets":4,"planned_reps":8,"planned_load":60}]}
Máximo 6 ejercicios. Ejemplo de exercise_id: press_pecho`;

// Bloqueo de pantalla durante el entrenamiento
// FIX [H4]: `request()` y `release()` pueden cruzarse: si `request()`
// sigue esperando cuando `release()` se ejecuta, el lock nunca se libera
// y la pantalla queda encendida. Coalescemos peticiones y hacemos que
// `release()` espere al `request()` en vuelo antes de soltar.
// [AUD26-1/U-8] Recuento de referencias: sesión y timer de descanso pueden
// solaparse; el cerrojo nativo sólo se pide con la primera referencia y sólo
// se suelta con la última. Antes, `restTimer.finish()` liberaba el lock que
// `startSession` había pedido y la pantalla podía apagarse a mitad del
// entreno.
let pendingWakeRequest = null;
let wakeRefs = 0;

const acquireNativeWakeLock = async () => {
    try {
        if ('wakeLock' in navigator) {
            wakeLock.lock = await navigator.wakeLock.request('screen');
        }
    } catch (err) {
        console.warn('Wake Lock no disponible:', err);
    }
};

export const wakeLock = {
    lock: null,
    refs: () => wakeRefs,
    request: async () => {
        wakeRefs += 1;
        if (wakeLock.lock) return;
        if (pendingWakeRequest) return pendingWakeRequest;
        pendingWakeRequest = (async () => {
            await acquireNativeWakeLock();
            pendingWakeRequest = null;
        })();
        return pendingWakeRequest;
    },
    // [AUD26-1/U-8] Re-adquisición sin tocar el recuento: el navegador suelta
    // el cerrojo al ocultarse la página; al volver, si alguien mantiene aún
    // referencia (sesión o timer), se pide de nuevo.
    reacquire: async () => {
        if (wakeRefs <= 0) return;
        if (wakeLock.lock && wakeLock.lock.released !== true) return;
        await acquireNativeWakeLock();
    },
    release: async () => {
        wakeRefs = Math.max(0, wakeRefs - 1);
        if (wakeRefs > 0) return;
        if (pendingWakeRequest) { try { await pendingWakeRequest; } catch (_e) { /* noop */ } }
        // Alguien pudo volver a pedir el lock mientras esperábamos.
        if (wakeRefs > 0) return;
        if (wakeLock.lock) {
            try {
                await wakeLock.lock.release();
            } catch (err) {
                console.warn('Error al liberar WakeLock:', err);
            }
            wakeLock.lock = null;
        }
    }
};

/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO IA ON-DEVICE (Gemini Nano)
 * [SEC-12] IA local opcional con fallback obligatorio
 * ============================================================================
 *
 * Reglas del módulo:
 *  - Nunca lanza sin controlar: toda función expuesta de tipo `safe*` devuelve
 *    `{ ok, value, error }` y jamás rechaza la promesa.
 *  - Solo se infiere en primer plano (foreground).
 *  - El resultado SIEMPRE pasa por `validate.js` antes de tocar la base de datos.
 *  - Sin soporte nativo: `state.aiSupported = false` y la app sigue igual.
 */

import { LOCAL_LLM_SYSTEM } from './config.js';
import { EXERCISE_CATALOG } from './exerciseCatalog.js';

const PLUGIN_TIMEOUT_MS = 45000;
// [D.6] Canonicalizar es una tarea corta (16 tokens). El timeout de 45 s dejaría
// al usuario mirando un spinner mientras el plugin no responde; 6 s es holgado.
const CANONICALIZE_TIMEOUT_MS = 6000;
const SUPPORTED_STATUS = 'available';

let pluginOverride = null;
let pluginOverridden = false;
let pluginPromise = null;
let availabilityStatus = 'unknown';
// [D.3] `init()` se llama en el arranque y tras cada descarga: sin este guard
// cada llamada registra otro listener de `systemAvailabilityChange`.
let availabilityListenerBound = false;

/**
 * El proxy de Capacitor implementa un trap `then`, por lo que devolverlo
 * directamente en una promesa hace que `await` lo trate como thenable y lance
 * `LocalLLM.then() is not implemented`. Siempre se envuelve en un objeto plano.
 */
const loadPlugin = async () => {
    if (pluginOverridden) return { native: pluginOverride };
    if (!pluginPromise) {
        pluginPromise = import('@capacitor/local-llm')
            .then((mod) => ({ native: mod.LocalLLM || null }))
            .catch(() => ({ native: null }));
    }
    return pluginPromise;
};

const isForeground = () => {
    try {
        return typeof document === 'undefined' || document.visibilityState !== 'hidden';
    } catch (_e) {
        return true;
    }
};

const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('La IA tardó demasiado')), ms);
    promise.then(
        (value) => { clearTimeout(timer); resolve(value); },
        (error) => { clearTimeout(timer); reject(error); }
    );
});

const setStateSafe = (patch) => {
    try {
        // Importación diferida para romper el ciclo data.js ↔ ai.js
        import('./data.js').then(({ getState, setState }) => setState({ ...getState(), ...patch })).catch(() => { /* noop */ });
    } catch (_e) { /* noop */ }
};

const extractJson = (text) => {
    const raw = String(text || '').trim();
    const fenced = raw.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    const start = fenced.indexOf('{');
    const end = fenced.lastIndexOf('}');
    if (start === -1 || end === -1 || end < start) throw new Error('Respuesta sin JSON');
    return JSON.parse(fenced.slice(start, end + 1));
};

export const ai = {
    /** Sobrescribe el plugin real (usado por tests con mock). */
    _setPlugin: (mock) => {
        pluginOverride = mock;
        pluginOverridden = true;
        pluginPromise = null;
    },
    _reset: () => {
        pluginOverride = null;
        pluginOverridden = false;
        pluginPromise = null;
        availabilityStatus = 'unknown';
        availabilityListenerBound = false;
    },

    /**
     * Consulta la disponibilidad del modelo en el dispositivo.
     * Actualiza `state.aiSupported` / `state.aiStatus`. Nunca lanza.
     */
    init: async () => {
        try {
            const { native: plugin } = await loadPlugin();
            if (!plugin || typeof plugin.systemAvailability !== 'function') {
                availabilityStatus = 'unsupported';
                setStateSafe({ aiSupported: false, aiStatus: availabilityStatus });
                return availabilityStatus;
            }
            const response = await withTimeout(plugin.systemAvailability(), 10000);
            availabilityStatus = String(response?.status || 'unavailable');
            setStateSafe({ aiSupported: availabilityStatus === SUPPORTED_STATUS, aiStatus: availabilityStatus });
            if (typeof plugin.addListener === 'function' && !availabilityListenerBound) {
                availabilityListenerBound = true;
                plugin.addListener('systemAvailabilityChange', (event) => {
                    availabilityStatus = String(event?.status || 'unavailable');
                    setStateSafe({ aiSupported: availabilityStatus === SUPPORTED_STATUS, aiStatus: availabilityStatus });
                }).catch(() => {
                    availabilityListenerBound = false;
                });
            }
        } catch (_e) {
            availabilityStatus = 'unavailable';
            setStateSafe({ aiSupported: false, aiStatus: availabilityStatus });
        }
        return availabilityStatus;
    },

    status: () => availabilityStatus,
    isAIAvailable: () => availabilityStatus === SUPPORTED_STATUS,

    /** Descarga el modelo si está en estado 'downloadable'. Nunca lanza. */
    download: async () => {
        try {
            const { native: plugin } = await loadPlugin();
            if (!plugin || typeof plugin.download !== 'function') return false;
            await withTimeout(plugin.download(), 120000);
            return true;
        } catch (_e) {
            return false;
        }
    },

    /**
     * Inferencia cruda. Lanza si no hay IA o si el modelo falla.
     * @param {string} prompt
     * @param {number} maxTokens 1..256 (limite duro de ML Kit)
     * @returns {Promise<string>}
     */
    ask: async (prompt, maxTokens = 128, opts = {}) => {
        if (!isForeground()) throw new Error('IA solo disponible en primer plano');
        if (!ai.isAIAvailable()) throw new Error('IA no disponible en este dispositivo');
        const { native: plugin } = await loadPlugin();
        if (!plugin || typeof plugin.prompt !== 'function') throw new Error('IA no disponible en este dispositivo');
        const tokens = Math.max(1, Math.min(256, parseInt(maxTokens, 10) || 128));
        const timeoutMs = Number.isFinite(opts?.timeoutMs) && opts.timeoutMs > 0
            ? opts.timeoutMs
            : PLUGIN_TIMEOUT_MS;
        const response = await withTimeout(plugin.prompt({
            prompt: String(prompt || ''),
            instructions: LOCAL_LLM_SYSTEM,
            options: { maximumOutputTokens: tokens, temperature: 0.3 }
        }), timeoutMs);
        const text = String(response?.text ?? '');
        if (!text.trim()) throw new Error('Respuesta vacía del modelo');
        return text;
    },

    /* ------------------------------------------------------------------ *
     * TAREAS DE ALTO NIVEL (todas 'safe': nunca rechazan)
     * ------------------------------------------------------------------ */

    /** F1 — Sugiere carga (kg) a partir del historial y el RIR objetivo. */
    suggestLoad: async ({ exerciseName, history = [], targetReps = 8, targetRir = 2 }) => {
        try {
            if (!Array.isArray(history) || history.length === 0) {
                return { ok: false, value: null, error: 'Sin historial para sugerir' };
            }
            const rows = history.slice(0, 6)
                .map((item) => `${item.reps}rep x ${item.load}kg RIR ${item.rir ?? '-'}`)
                .join(' | ');
            const text = await ai.ask(
                `## TAREA: numero\nEjercicio: ${exerciseName}\nHistorial reciente: ${rows}\nSiguiente serie: ${targetReps} reps, RIR ${targetRir}. Devuelve SOLO la carga sugerida en kg.`,
                16
            );
            const value = parseFloat(text.replace(',', '.').replace(/[^0-9.-]/g, ''));
            if (!Number.isFinite(value) || value <= 0 || value > 1000) throw new Error('Carga fuera de rango');
            return { ok: true, value: Math.round(value * 2) / 2, error: null };
        } catch (error) {
            return { ok: false, value: null, error: error.message };
        }
    },

    /** F2 — Convierte un nombre libre en un exercise_id canónico del catálogo. */
    canonicalize: async (freeName) => {
        try {
            const name = String(freeName || '').trim();
            if (!name) return { ok: false, value: null, error: 'Nombre vacío' };
            const catalog = Object.entries(EXERCISE_CATALOG)
                .map(([id, item]) => `${id}:${item.name}`)
                .join(', ');
            const text = await ai.ask(
                `## TAREA: id\nNombre del usuario: ${name}\nLista: ${catalog}\nDevuelve SOLO el exercise_id.`,
                16,
                { timeoutMs: CANONICALIZE_TIMEOUT_MS }
            );
            const id = text.trim().split(/[\s,.;]+/)[0];
            if (!id || id === 'sin_coincidencia' || !EXERCISE_CATALOG[id]) throw new Error('Sin coincidencia en el catálogo');
            return { ok: true, value: id, error: null };
        } catch (error) {
            return { ok: false, value: null, error: error.message };
        }
    },

    /** F3 — Recomendación corta (1 frase) para un ejercicio. */
    recommend: async ({ exerciseId, name, goal = '', metrics = '' }) => {
        try {
            const text = await ai.ask(
                `## TAREA: texto\nEjercicio: ${name} (${exerciseId})\nObjetivo: ${goal || 'fuerza'}\nMétricas: ${metrics || 'sin datos'}\nDevuelve 1 frase de consejo para la próxima serie.`,
                64
            );
            const clean = text.replace(/\s+/g, ' ').trim().slice(0, 240);
            if (!clean) throw new Error('Respuesta vacía');
            return { ok: true, value: clean, error: null };
        } catch (error) {
            return { ok: false, value: null, error: error.message };
        }
    },

    /** F4 — Insight de la semana a partir de métricas ya calculadas. */
    insight: async (metrics = {}) => {
        try {
            const payload = JSON.stringify(metrics).slice(0, 600);
            const text = await ai.ask(
                `## TAREA: texto\nMétricas: ${payload}\nResume la semana en 1 párrafo corto (máx. 40 palabras) para el atleta.`,
                96
            );
            const clean = text.replace(/\s+/g, ' ').trim().slice(0, 500);
            if (!clean) throw new Error('Respuesta vacía');
            return { ok: true, value: clean, error: null };
        } catch (error) {
            return { ok: false, value: null, error: error.message };
        }
    },

    /**
     * F5 — Genera una sesión (JSON) con el límite duro de 256 tokens.
     * El caller debe validar con `validate.js` antes de importar.
     */
    generateSession: async ({ goal = 'fuerza', sessionIndex = 1, avoid = [] } = {}) => {
        try {
            const catalog = Object.entries(EXERCISE_CATALOG)
                .map(([id, item]) => `${id}:${item.name}:${item.pattern}`)
                .join(', ');
            const text = await ai.ask(
                `## TAREA: sesion\nObjetivo: ${goal}\nSesión número: ${sessionIndex}\nEvitar ya usados: ${avoid.join(', ') || 'ninguno'}\nCatálogo: ${catalog}\nDevuelve SOLO el JSON de la sesión.`,
                256
            );
            const parsed = extractJson(text);
            if (!parsed || !Array.isArray(parsed.exercises) || parsed.exercises.length === 0) {
                throw new Error('JSON de sesión sin ejercicios');
            }
            return { ok: true, value: parsed, error: null };
        } catch (error) {
            return { ok: false, value: null, error: error.message };
        }
    }
};

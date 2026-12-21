import { cleanLibrary, checkLimits } from './library.js';
/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE VALIDACIÓN
 * [SEC-04] Validación Exhaustiva & Sanitización de Entrada
 * ============================================================================
 */

import { MAX_IMPORT_BYTES, ID_PATTERN, MAX_ID_LENGTH, DB_SCHEMA_VERSION } from './config.js';
import { utils } from './utils.js';
import { normalizeExerciseId, normalizeEquipmentCsv } from './exerciseCatalog.js';
import { importPayload } from './importPayload.js';

const yieldToMain = () => new Promise(resolve => setTimeout(resolve, 0));
const RESERVED_IDS = new Set(['__proto__', 'constructor', 'prototype']);

// [REVISIÓN UI 2026-12/MEDIA-2] Canal de ajustes de importación: el saneado
// clampa reps/carga al MISMO rango que la edición (U-13: 1-200 / 0-2000) y
// acumula aquí cada ajuste para que el llamador lo enseñe en un toast
// (precedente U-13: clamp visible, no silencioso). Los entry points de
// importación (validate.json / sessionPayload / backupJSON) lo vacían al
// empezar; takeImportAdjustments() lo drena.
let importAdjustments = [];
const recordImportAdjustment = (msg) => { importAdjustments.push(msg); };

export const validate = {
    /**
     * Valida un identificador (week_id / session_id / exercise_id).
     * Si no cumple el formato seguro, genera uno nuevo con utils.uuid().
     * Nunca rechaza la importación por un ID malo; siempre devuelve un ID seguro.
     */
    id: (value, name = 'id', defaultVal = null) => {
        const str = validate.string(value, MAX_ID_LENGTH, name, '');
        if (str === '') return defaultVal ?? utils.uuid();
        if (ID_PATTERN.test(str)) return str;
        console.warn(`[SEC-04] ID "${str.slice(0, 40)}" de "${name}" tiene formato inseguro; reemplazado por UUID seguro.`);
        return utils.uuid();
    },
    number: (value, min, max, name) => {
        // [AUD26-1/U-11] Normaliza coma/punto decimal antes de validar.
        const num = utils.parseDecimal(value);
        if (num === null) throw new Error(`${name} debe ser un número válido`);
        if (num < min || num > max) throw new Error(`${name} debe estar entre ${min} y ${max}`);
        return num;
    },
    /**
     * [REVISIÓN UI 2026-12/MEDIA-2] Drena los ajustes de reps/carga que el
     * saneado de importación aplicó por clamp al rango de edición (U-13).
     * El llamador los enseña en un toast: clamp visible, no silencioso.
     */
    takeImportAdjustments: () => {
        const list = importAdjustments;
        importAdjustments = [];
        return list;
    },
    string: (value, maxLength = 500, _name = 'Campo', defaultVal = '') => {
        if (value === null || value === undefined) return defaultVal;
        const str = String(value)
            .replace(/\[span_\d+\]\((?:start_span|end_span)\)/g, '')
            .trim();
        if (str.length > maxLength) return str.substring(0, maxLength);
        return str;
    },
    json: (str) => {
        if (!str || typeof str !== 'string') throw new Error("Entrada vacía o no es texto");
        if (str.length > MAX_IMPORT_BYTES) throw new Error("El archivo excede el tamaño máximo permitido (5 MB)");

        // [REVISIÓN UI 2026-12/MEDIA-2] Canal de ajustes fresco por importación.
        validate.takeImportAdjustments();

        // [F1] Parser único: acepta JSON puro, BOM, fences y prosa.
        const obj = importPayload.parse(str, { maxChars: MAX_IMPORT_BYTES });
        importPayload.assertType(importPayload.detectType(obj), 'week');

        // week_ref debe ser objeto, no array
        const weekObj = obj.week_ref || obj.week;
        if (weekObj !== undefined && (typeof weekObj !== 'object' || Array.isArray(weekObj))) {
            throw new Error("'week_ref' debe ser un objeto");
        }
        if (!weekObj) throw new Error("Falta el campo 'week_ref' o 'week'");

        const sessions = obj.sessions;
        if (!sessions || !Array.isArray(sessions)) throw new Error("'sessions' debe ser una lista");
        if (sessions.length > 50) throw new Error("La semana contiene demasiadas sesiones (máximo 50)");

        // Validar schema_version si viene en el payload (para futuras migraciones)
        const schemaVersion = parseInt(obj.schema_version, 10) || 1;

        return validate.sanitizeWeekObject({
            week: weekObj,
            sessions: sessions,
            generated_at: obj.generated_at || utils.isoNow(),
            schema_version: schemaVersion
        });
    },
    sessionPayload: (str) => {
        if (!str || typeof str !== 'string') throw new Error("Entrada de día vacía");
        if (str.length > MAX_IMPORT_BYTES) throw new Error("El archivo de día supera el límite permitido");

        // [REVISIÓN UI 2026-12/MEDIA-2] Canal de ajustes fresco por importación.
        validate.takeImportAdjustments();

        const obj = importPayload.parse(str, { maxChars: MAX_IMPORT_BYTES });
        importPayload.assertType(importPayload.detectType(obj), 'session');

        const rawSession = obj.session && typeof obj.session === 'object' && !Array.isArray(obj.session)
            ? obj.session
            : (Array.isArray(obj.sessions) && obj.sessions.length === 1 ? obj.sessions[0] : null);
        if (!rawSession || typeof rawSession !== 'object' || Array.isArray(rawSession)) {
            throw new Error("El día debe contener un objeto 'session' o un único elemento en 'sessions'");
        }

        // Reutilizamos el saneado de semana con una semana ficticia segura:
        // así el día conserva exactamente las mismas reglas que una sesión
        // importada dentro de una semana (límites, IDs, máquina, series).
        const cleanWeek = validate.sanitizeWeekObject({
            week: { week_id: utils.uuid(), week_number: 1 },
            sessions: [rawSession],
            generated_at: obj.exported_at || utils.isoNow(),
            schema_version: obj.schema_version || DB_SCHEMA_VERSION
        });

        let sourceWeek = null;
        if (obj.source_week && typeof obj.source_week === 'object' && !Array.isArray(obj.source_week)) {
            const rawId = validate.string(obj.source_week.week_id, MAX_ID_LENGTH, 'source_week_id', '');
            const sourceId = rawId && ID_PATTERN.test(rawId) && !RESERVED_IDS.has(rawId) ? rawId : null;
            if (sourceId) {
                sourceWeek = {
                    week_id: sourceId,
                    week_number: parseInt(obj.source_week.week_number, 10) || null
                };
            }
        }

        return {
            payload_type: 'session',
            schema_version: DB_SCHEMA_VERSION,
            exported_at: validate.string(obj.exported_at, 50, 'exported_at', ''),
            source_week: sourceWeek,
            session: cleanWeek.sessions[0]
        };
    },
    backupJSON: async (str) => {
        if (!str || typeof str !== 'string') throw new Error("Entrada de backup vacía");
        if (str.length > MAX_IMPORT_BYTES * 2) throw new Error("El archivo de backup supera el límite permitido");

        // [REVISIÓN UI 2026-12/MEDIA-2] Canal de ajustes fresco por importación.
        validate.takeImportAdjustments();

        // [F1] Mismo parser tolerante que la importación de semana.
        const obj = importPayload.parse(str, { maxChars: MAX_IMPORT_BYTES * 2 });
        importPayload.assertType(importPayload.detectType(obj), 'backup');
        await yieldToMain();

        if (!obj || typeof obj !== 'object') throw new Error("Formato de backup inválido");

        let extractedData = null;
        if (obj.backup_meta && obj.data) {
            extractedData = obj.data;
        } else if (obj.weeks && typeof obj.weeks === 'object') {
            extractedData = obj;
        } else if (obj.export_meta && Array.isArray(obj.backups) && obj.backups.length > 0) {
            // [AUD26-1/F-6] Se escanean las copias en orden (la más reciente
            // primero): una exportación de emergencia puede contener null en
            // los backups ilegibles, y tomar solo backups[0] rechazaba un
            // archivo que aún tenía copias sanas.
            for (const entry of obj.backups) {
                const candidate = entry && entry.data;
                if (candidate && typeof candidate === 'object' && candidate.weeks
                    && typeof candidate.weeks === 'object' && !Array.isArray(candidate.weeks)
                    && Object.keys(candidate.weeks).length > 0) {
                    extractedData = candidate;
                    break;
                }
            }
        }
        
        if (!extractedData || !extractedData.weeks || typeof extractedData.weeks !== 'object' || Array.isArray(extractedData.weeks)) {
            throw new Error("El archivo no contiene semanas válidas");
        }
        if (Object.keys(extractedData.weeks).length === 0) {
            throw new Error("El archivo no contiene semanas válidas");
        }

        const cleanWeeks = {};
        const weekEntries = Object.entries(extractedData.weeks);
        let skipped = 0;
        for (let i = 0; i < weekEntries.length; i++) {
            const [key, w] = weekEntries[i];
            if (w && typeof w === 'object') {
                try {
                    const cleanWeek = validate.sanitizeWeekObject(w);
                    const weekId = cleanWeek.week.week_id;
                    // [B.5] ID_PATTERN admite `__proto__`/`constructor`: asignarlos
                    // a un objeto literal cambia su prototipo en vez de crear una
                    // propiedad, y entonces `weeks.algo` empieza a resolverse
                    // contra la semana. Se descartan como inválidos.
                    if (weekId === '__proto__' || weekId === 'constructor' || weekId === 'prototype') {
                        throw new Error(`week_id reservado: ${weekId}`);
                    }
                    cleanWeeks[weekId] = cleanWeek;
                } catch (err) {
                    skipped += 1;
                    console.warn(`Semana ignorada por error de validación: ${key}`, err);
                }
            } else {
                skipped += 1;
            }
            if (i % 5 === 0 && i > 0) await yieldToMain();
        }

        // Si el archivo traía semanas y ninguna sobrevivió, rechazarlo:
        // un restore "sustituir" con weeks vacío borraría toda la base.
        if (weekEntries.length > 0 && Object.keys(cleanWeeks).length === 0) {
            throw new Error(`Ninguna semana del backup es válida (${skipped} ignoradas)`);
        }

        const cleanSeasons = validate.sanitizeSeasons(extractedData.seasons);
        const cleanCatalogs = validate.sanitizeCatalogs(extractedData.catalogs);
        // [AUD26-1/F-5] El backup se estampa con schema v4: sin remapear aquí
        // las claves legacy de prioridad quedan muertas para temporadas y
        // analytics (migrateSchema solo remapea < 4).
        const catalogs = utils.normalizeCatalogs(cleanCatalogs);
        const seasons = utils.remapPriorityKeys(cleanSeasons, cleanWeeks, catalogs);

        return {
            schema_version: DB_SCHEMA_VERSION,
            weeks: cleanWeeks,
            seasons,
            catalogs,
            skipped_weeks: skipped,
            modified_at: utils.isoNow()
        };
    },
    sanitizeWeekObject: (raw) => {
        const rawWeek = raw.week || raw.week_ref || {};
        const weekId = validate.id(rawWeek.week_id, 'week_id');
        if (RESERVED_IDS.has(weekId)) {
            throw new Error(`week_id reservado: ${weekId}`);
        }
        let weekNum = parseInt(rawWeek.week_number, 10);
        if (isNaN(weekNum) || weekNum < 1) weekNum = 1;

        const cleanWeekRef = {
            week_id: weekId,
            week_number: weekNum,
            source: validate.string(rawWeek.source, 50, 'source', 'Importado'),
            notes: validate.string(rawWeek.notes, 1000, 'notes', ''),
            // [AUD26-1/F-8] Timestamps normalizados (basura → null → default).
            modified_at: validate.timestamp(rawWeek.modified_at) || validate.timestamp(raw.generated_at) || utils.isoNow()
        };

        const rawSessions = Array.isArray(raw.sessions) ? raw.sessions : [];
        // [AUD26-1/F-9] Rechazo explícito en vez de truncamiento silencioso
        // (la importación de semana ya rechazaba >50 sesiones: misma regla).
        if (rawSessions.length > 50) throw new Error('La semana contiene demasiadas sesiones (máximo 50)');
        const cleanSessions = rawSessions.map((s, sIdx) => {
            const sId = validate.id(s.session_id, 'session_id', `Día ${sIdx + 1}`);
            const completion = s.session_completion || {};
            const validStatus = ['pending', 'in_progress', 'completed'].includes(completion.status) ? completion.status : 'pending';

            const rawExercises = Array.isArray(s.exercises) ? s.exercises : [];
            if (rawExercises.length > 50) throw new Error('El día contiene demasiados ejercicios (máximo 50)'); // [AUD26-1/F-9]
            const instanceIds = new Set();
            const cleanExercises = rawExercises.map((e, eIdx) => {
                const rawExId = typeof e.exercise_id==='string' && /^[a-zA-Z0-9_]{1,64}-[a-zA-Z0-9_]{1,64}$/.test(e.exercise_id)
                    ? e.exercise_id : validate.id(e.exercise_id, 'exercise_id');
                const baseId = normalizeExerciseId(rawExId);
                let exId = baseId;
                let suffix = 2;
                while (instanceIds.has(exId)) exId = baseId.slice(0, 56) + '__' + suffix++;
                instanceIds.add(exId);
                const machineId = e.machine_id || (exId !== baseId && baseId.split('-').slice(1).join('-'));
                const exName = validate.string(e.name, 100, 'name', `Ejercicio ${eIdx + 1}`);
                const rawCanonical = validate.string(e.canonical_exercise_id, MAX_ID_LENGTH, 'canonical_exercise_id', '');
                const canonicalExerciseId = rawCanonical ? normalizeExerciseId(rawCanonical) : exId !== baseId ? baseId.split('-')[0] : null;

                let baseline = null;
                if (e.baseline && typeof e.baseline === 'object') {
                    if (Array.isArray(e.baseline.set_plan)) {
                        if (e.baseline.set_plan.length > 50) throw new Error('El plan base contiene demasiadas series (máximo 50)'); // [AUD26-1/F-9]
                        baseline = {
                            set_plan: e.baseline.set_plan.map((sp, spIdx) => ({
                                set_index: Number.isFinite(parseInt(sp.set_index, 10)) ? parseInt(sp.set_index, 10) : (spIdx + 1),
                                reps: Math.min(200, Math.max(1, parseInt(sp.reps, 10) || 10)),
                                load: utils.parseDecimal(sp.load) === null ? null : Math.min(2000, Math.max(0, utils.parseDecimal(sp.load))),
                                ...(Number.isInteger(sp.target_rir) && sp.target_rir >= 0 && sp.target_rir <= 4 ? { target_rir:sp.target_rir } : {}),
                                unit: validate.string(sp.unit, 10, 'unit', 'kg')
                            }))
                        };
                    } else {
                        baseline = {
                            planned_sets: Math.min(50, Math.max(1, parseInt(e.baseline.planned_sets, 10) || 3)),
                            planned_reps: Math.min(200, Math.max(1, parseInt(e.baseline.planned_reps, 10) || 10)),
                            planned_load: Math.min(2000, Math.max(0, utils.parseDecimal(e.baseline.planned_load) || 0))
                        };
                    }
                }

                let override = null;
                if (e.override && typeof e.override === 'object') {
                    override = {
                        planned_sets: Math.min(50, Math.max(1, parseInt(e.override.planned_sets, 10) || 3)),
                        planned_reps: Math.min(200, Math.max(1, parseInt(e.override.planned_reps, 10) || 10)),
                        planned_load: Math.min(2000, Math.max(0, parseFloat(e.override.planned_load) || 0))
                    };
                }

                // Validar target_1rm si existe (estructura: { value: number, date: string? })
                let target_1rm = null;
                if (e.target_1rm && typeof e.target_1rm === 'object') {
                    const t1 = e.target_1rm;
                    const val = parseFloat(t1.value);
                    if (!isNaN(val) && val >= 0 && val <= 1000) {
                        target_1rm = {
                            value: val,
                            date: t1.date ? validate.string(t1.date, 20, 'date', null) : null
                        };
                    }
                }

                const rawSets = e.execution && Array.isArray(e.execution.sets) ? e.execution.sets : [];
                if (rawSets.length > 50) throw new Error('El ejercicio contiene demasiadas series (máximo 50)'); // [AUD26-1/F-9]
                const cleanSets = rawSets.map((st, stIdx) => {
                    // [REVISIÓN UI 2026-12/MEDIA-2] parseDecimal (coma/punto
                    // es-ES: '72,5' → 72.5, antes parseFloat lo truncaba a 72)
                    // y el MISMO rango de clamp que la edición (U-13: reps
                    // 1-200, carga 0-2000 kg). Antes: reps ≤999 / carga ≤9999
                    // con 0 reps admitido → un set importado mutaba al editarlo.
                    // Cada ajuste se registra para el toast de aviso.
                    const repsRaw = (st.reps !== null && st.reps !== undefined && st.reps !== '') ? utils.parseDecimal(st.reps) : null;
                    const loadRaw = (st.load !== null && st.load !== undefined && st.load !== '') ? utils.parseDecimal(st.load) : null;
                    let reps = repsRaw;
                    if (reps !== null) {
                        const clampedReps = Math.min(200, Math.max(1, reps));
                        if (clampedReps !== reps) recordImportAdjustment(`reps ${reps} → ${clampedReps}`);
                        reps = clampedReps;
                    }
                    let load = loadRaw;
                    if (load !== null) {
                        const clampedLoad = Math.min(2000, Math.max(0, load));
                        if (clampedLoad !== load) recordImportAdjustment(`carga ${load} → ${clampedLoad} kg`);
                        load = clampedLoad;
                    }
                    let rir = st.rir !== null && st.rir !== undefined && st.rir !== '' ? parseInt(st.rir, 10) : null;
                    if (rir !== null && (isNaN(rir) || rir < 0 || rir > 4)) rir = null;

                    return {
                        set_index: stIdx,
                        ...(st.drop===true?{drop:true}:{}),
                        ...(typeof st.variant==='string' && /^[a-zA-Z0-9_-]{1,200}$/.test(st.variant) && !Object.hasOwn(Object.prototype,st.variant) ? {
                            variant:st.variant,equipment_id:validate.string(st.equipment_id,100),equipment_name:validate.string(st.equipment_name,100)
                        } : {}),
                        ...(Number.isInteger(st.plan_index) && st.plan_index >= 0 && st.plan_index < 50 ? {plan_index:st.plan_index} : {}),
                        reps: reps,
                        load: load,
                        rir: rir,
                        rir_is_open_ended: rir === 4 && Boolean(st.rir_is_open_ended),
                        notes: validate.string(st.notes, 500, 'set_notes', ''),
                        completed_at: validate.timestamp(st.completed_at), // [AUD26-1/F-8]
                        is_extra: Boolean(st.is_extra)
                    };
                });

                const exCompletion = e.completion || {};
                return {
                    exercise_id: exId,
                    ...(['A','B','C','D'].includes(e.superset)?{superset:e.superset}:{}),
                    canonical_exercise_id: canonicalExerciseId,
                    ...(machineId && ID_PATTERN.test(machineId) ? {machine_id:validate.string(machineId,64)} : {}),
                    ...(e.pattern ? {pattern:validate.string(e.pattern,50)} : {}),
                    ...(e.group ? {group:validate.string(e.group,50)} : {}),
                    ...(e.original_variant ? {original_variant:validate.string(e.original_variant,200)} : {}),
                    ...(typeof e.progression === 'string' ? {progression:validate.string(e.progression,1000)} : {}),
                    name: exName,
                    machine_name: validate.string(e.machine_name || e.equipment_csv_name, 100, 'machine_name', 'General'),
                    equipment_csv_name: normalizeEquipmentCsv(validate.string(e.equipment_csv_name, 100, 'equipment_csv_name', '')),
                    recommendations: validate.string(e.recommendations, 500, 'recommendations', ''),
                    baseline: baseline,
                    override: override,
                    target_1rm: target_1rm,
                    execution: { sets: cleanSets },
                    completion: {
                        status: exCompletion.status === 'completed' ? 'completed' : 'pending',
                        completed_at: validate.timestamp(exCompletion.completed_at) // [AUD26-1/F-8]
                    },
                    notes: validate.string(e.notes, 2000, 'notes', ''),
                    modified_at: validate.timestamp(e.modified_at) || utils.isoNow() // [AUD26-1/F-8]
                };
            });

            return {
                session_id: sId,
                title: validate.string(s.title, 100, 'title', 'Entreno'),
                goal_summary: validate.string(s.goal_summary, 500, 'goal_summary', ''),
                estimated_duration_min: parseInt(s.estimated_duration_min, 10) || 45,
                session_completion: {
                    status: validStatus,
                    // [AUD26-1/F-8] Timestamps normalizados: basura → null.
                    started_at: validate.timestamp(completion.started_at),
                    completed_at: validate.timestamp(completion.completed_at)
                },
                scheduled_date: validate.date(s.scheduled_date),
                session_notes: validate.string(s.session_notes, 2000, 'session_notes', ''),
                exercises: cleanExercises,
                // [AUD26-1/F-4] No estampar "ahora" en sesiones importadas sin
                // timestamp: un backup antiguo o un plan externo ganarían el LWW
                // contra ediciones locales recientes. Sin modified_at el lado se
                // trata como "perdido" en pickLatest (gana el local con timestamp).
                // [REVISIÓN Chew 2026-12] F-8 también a nivel SESIÓN: basura →
                // null. pickLatest ya lo perdía vía Date-parse, pero por
                // consistencia con semana/ejercicio/serie se normaliza aquí.
                modified_at: validate.timestamp(s.modified_at)
            };
        });

        return {
            week: cleanWeekRef,
            sessions: cleanSessions,
            generated_at: raw.generated_at || utils.isoNow(),
            schema_version: raw.schema_version || DB_SCHEMA_VERSION
        };
    },
    date: (value) => {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
        const [year, month, day] = value.split('-').map(Number);
        const date = new Date(year, month - 1, day);
        return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? value : null;
    },
    // [AUD26-1/F-8] Timestamps: lo que no parsea se normaliza a null. Basura
    // como 'no-es-fecha' colaba en completed_at/started_at/modified_at y
    // corrompía agenda (sesión fantasma en "hoy"), analytics (día null) y
    // merge (NaN descartaba el incoming en silencio).
    timestamp: (value) => {
        if (value === null || value === undefined || value === '') return null;
        const parsed = new Date(value);
        return Number.isNaN(parsed.getTime()) ? null : value;
    },
    sanitizeCatalogs: (rawCatalogs) => {
        const clean = { exercises: {}, machines: {} };
        if (!rawCatalogs || typeof rawCatalogs !== 'object' || Array.isArray(rawCatalogs)) return clean;

        const sanitizeList = (rawList, type) => {
            const out = {};
            if (!rawList || typeof rawList !== 'object' || Array.isArray(rawList)) return out;
            const max = type === 'exercises' ? 500 : 200;
            Object.entries(rawList).slice(0, max).forEach(([key, item]) => {
                if (!item || typeof item !== 'object' || Array.isArray(item)) return;
                const id = validate.string(item.id || key, MAX_ID_LENGTH, `${type}_id`, '');
                if (!id || !ID_PATTERN.test(id) || RESERVED_IDS.has(id)) return;
                const name = validate.string(item.name, 100, `${type}_name`, '');
                if (!name) return;
                const created = item.created_at || utils.isoNow();
                const modified = item.modified_at || created;
                if (type === 'exercises') {
                    out[id] = {
                        id,
                        name,
                        group: validate.string(item.group, 50, 'group', ''),
                        pattern: validate.string(item.pattern, 50, 'pattern', ''),
                        custom: item.custom !== false,
                        created_at: created,
                        modified_at: modified
                    };
                } else {
                    out[id] = {
                        id,
                        name,
                        equipment_csv: validate.string(item.equipment_csv, 100, 'equipment_csv', name),
                        custom: item.custom !== false,
                        created_at: created,
                        modified_at: modified
                    };
                }
            });
            return out;
        };

        checkLimits(rawCatalogs);
        if (rawCatalogs.library) clean.library = cleanLibrary(rawCatalogs.library);
        clean.exercises = sanitizeList(rawCatalogs.exercises, 'exercises');
        clean.machines = sanitizeList(rawCatalogs.machines, 'machines');
        return clean;
    },
    sanitizeSeasons: (rawSeasons) => {
        if (!rawSeasons || typeof rawSeasons !== 'object' || Array.isArray(rawSeasons)) return {};
        const seasons = {};
        Object.values(rawSeasons).forEach((season) => {
            if (!season || typeof season !== 'object') return;
            const seasonId = validate.id(season.season_id, 'season_id');
            const startDate = validate.date(season.start_date);
            const endDate = season.end_date === null || season.end_date === undefined ? null : validate.date(season.end_date);
            if (!startDate || (endDate && endDate < startDate)) return;
            const objective = ['strength', 'hypertrophy', 'maintenance', 'return'].includes(season.objective) ? season.objective : 'strength';
            seasons[seasonId] = {
                season_id: seasonId,
                name: validate.string(season.name, 80, 'season_name', 'Temporada'),
                start_date: startDate,
                end_date: endDate,
                objective,
                priority_exercise_keys: Array.isArray(season.priority_exercise_keys) ? season.priority_exercise_keys.slice(0, 30).map(key => validate.string(key, 200)).filter(Boolean) : [],
                notes: validate.string(season.notes, 500, 'season_notes', ''),
                created_at: season.created_at || utils.isoNow(),
                modified_at: season.modified_at || utils.isoNow()
            };
        });
        const timestamp = (value) => {
            const parsed = new Date(value).getTime();
            return Number.isNaN(parsed) ? null : parsed;
        };
        const active = Object.values(seasons).filter(season => !season.end_date).sort((a, b) => {
            const modified = (timestamp(b.modified_at) ?? -Infinity) - (timestamp(a.modified_at) ?? -Infinity);
            if (modified) return modified;
            const created = (timestamp(b.created_at) ?? -Infinity) - (timestamp(a.created_at) ?? -Infinity);
            return created || b.season_id.localeCompare(a.season_id);
        });
        if (active.length > 1) {
            const winner = active[0];
            active.slice(1).forEach((season) => {
                const beforeWinner = new Date(`${winner.start_date}T12:00:00`);
                beforeWinner.setDate(beforeWinner.getDate() - 1);
                const candidate = `${beforeWinner.getFullYear()}-${String(beforeWinner.getMonth() + 1).padStart(2, '0')}-${String(beforeWinner.getDate()).padStart(2, '0')}`;
                season.end_date = candidate >= season.start_date ? candidate : season.start_date;
                season.modified_at = winner.modified_at;
            });
        }
        return seasons;
    }
};

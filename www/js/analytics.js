import { utils } from './utils.js';
import { getDb } from './data.js';
import { normalizeExerciseId, buildVariantKeyForExercise, resolveMachine } from './exerciseCatalog.js';
import { perf } from './perf.js';

const round = (value) => Math.round(value * 10) / 10;
const valid = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
const day = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const sessionKey = (weekId, sessionId) => `${weekId}:${sessionId}`;
const sortObs = (a, b) => a.date.localeCompare(b.date) || a.session_key.localeCompare(b.session_key);
const ALL_TIME = { start: null, end: null };

function subtractNaturalMonths(now, months) {
    const targetMonth = now.getMonth() - months;
    const year = now.getFullYear() + Math.floor(targetMonth / 12);
    const month = (targetMonth % 12 + 12) % 12;
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(now.getDate(), lastDay));
}

function buildExposuresFrom(observations) {
    const best = new Map();
    observations.forEach((item) => {
        // [Opción D · 2026-12] Ya no se limita a confianza 'high': entra toda
        // serie con e1RM ajustable por RIR (cualquier nº de reps). Antes, quien
        // entrenaba a 9-15 reps veía "—" en Historial/Análisis pese a sumarle
        // tonelaje; la etiqueta de confianza se conserva para rotular la
        // fiabilidad con honestidad en la UI.
        if (item.adjusted_e1rm === null) return;
        const key = `${item.exercise_key}:${item.session_key}:${item.date}`;
        if (!best.has(key) || best.get(key).adjusted_e1rm < item.adjusted_e1rm) best.set(key, item);
    });
    return [...best.values()].sort(sortObs);
}

const index = {
    built: false,
    db: null,
    modifiedAt: null,
    observations: [],
    variants: [],
    observationsByKey: new Map(),
    exposuresByKey: new Map(),
    allExposures: [],
    completedSessions: [],
    plannedSessions: []
};

function buildIndex(db) {
    const modifiedAt = db && db.modified_at ? db.modified_at : null;
    if (index.built && index.db === db && index.modifiedAt === modifiedAt) return index;

    perf.begin('analytics.index');
    try {
        const observations = [];
        const completedSessions = [];
        const plannedSessions = [];
        const catalogs = db && db.catalogs ? db.catalogs : null;

        Object.entries((db && db.weeks) || {}).forEach(([weekId, week]) => {
            (week.sessions || []).forEach((session) => {
                const completed = session.session_completion?.status === 'completed';
                const date = completed ? day(session.session_completion.completed_at || session.session_completion.started_at) : null;
                const key = sessionKey(weekId, session.session_id);
                if (session.scheduled_date) plannedSessions.push({ key, scheduled_date: session.scheduled_date });
                if (completed) completedSessions.push({ key, date, scheduled_date: session.scheduled_date || null });
                (session.exercises || []).forEach((exercise) => {
                    const exerciseKey = buildVariantKeyForExercise(exercise, catalogs);
                    const machine = resolveMachine(exercise, catalogs);
                    (exercise.execution?.sets || []).forEach((set, idx) => {
                        const confidence = analytics.classifyObservation(set, completed);
                        if (!date || confidence === 'invalid') return;
                        observations.push({
                            week_id: weekId,
                            session_id: session.session_id,
                            session_key: key,
                            date,
                            exercise_key: set.variant ? (Object.hasOwn(catalogs?.library?.links || {},set.variant) ? catalogs.library.links[set.variant] : set.variant) : exerciseKey,
                            exercise_id: exercise.exercise_id || null,
                            canonical_exercise_id: exercise.canonical_exercise_id || normalizeExerciseId(exercise.exercise_id) || null,
                            display_name: exercise.name || 'Ejercicio',
                            equipment_name: set.equipment_name || machine.name || 'General',
                            set_index: set.set_index ?? idx,
                            reps: Number(set.reps),
                            load: Number(set.load),
                            rir: set.rir ?? null,
                            rir_is_open_ended: Boolean(set.rir_is_open_ended),
                            notes: set.notes || '',
                            raw_e1rm: analytics.estimate1RM(set.load, set.reps),
                            adjusted_e1rm: analytics.estimateAdjusted1RM(set.load, set.reps, set.rir, set.rir_is_open_ended),
                            confidence
                        });
                    });
                });
            });
        });
        observations.sort(sortObs);

        const observationsByKey = new Map();
        observations.forEach((item) => {
            const list = observationsByKey.get(item.exercise_key);
            if (list) list.push(item);
            else observationsByKey.set(item.exercise_key, [item]);
        });

        const variants = [...new Map(observations.map(item => [item.exercise_key, {
            exercise_key: item.exercise_key,
            display_name: item.display_name,
            equipment_name: item.equipment_name
        }])).values()].sort((a, b) => `${a.display_name}${a.equipment_name}`.localeCompare(`${b.display_name}${b.equipment_name}`));

        const exposuresByKey = new Map();
        observationsByKey.forEach((list, key) => {
            exposuresByKey.set(key, buildExposuresFrom(list));
        });

        index.built = true;
        index.db = db;
        index.modifiedAt = modifiedAt;
        index.observations = observations;
        index.variants = variants;
        index.observationsByKey = observationsByKey;
        index.exposuresByKey = exposuresByKey;
        index.allExposures = buildExposuresFrom(observations);
        index.completedSessions = completedSessions.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || a.key.localeCompare(b.key));
        index.plannedSessions = plannedSessions;
    } finally {
        perf.end('analytics.index');
    }
    return index;
}

const dateInBounds = (date, bounds) => {
    if (!date || bounds === null) return false;
    if (bounds.start === null && bounds.end === null) return true;
    return (!bounds.start || date >= bounds.start) && (!bounds.end || date <= bounds.end);
};

const buildAdherence = (idx, bounds) => {
    const planned = bounds === null
        ? []
        : idx.plannedSessions.filter((item) => dateInBounds(item.scheduled_date, bounds));
    const plannedKeys = new Set(planned.map((item) => item.key));
    const completedKeys = new Set();
    const unplannedKeys = [];
    const seenUnplanned = new Set();

    idx.completedSessions.forEach((session) => {
        const isPlanned = plannedKeys.has(session.key);
        const occurredInPeriod = dateInBounds(session.date, bounds)
            || (bounds && bounds.start === null && bounds.end === null);
        if (isPlanned || occurredInPeriod) completedKeys.add(session.key);
        if (!isPlanned && occurredInPeriod && !seenUnplanned.has(session.key)) {
            seenUnplanned.add(session.key);
            unplannedKeys.push(session.key);
        }
    });

    const completedPlannedKeys = [...plannedKeys].filter((key) => completedKeys.has(key)).sort();
    return {
        planned_session_keys: [...plannedKeys].sort(),
        completed_planned_session_keys: completedPlannedKeys,
        unplanned_completed_session_keys: unplannedKeys,
        planned_sessions: plannedKeys.size,
        completed_sessions: completedPlannedKeys.length,
        completed_planned_sessions: completedPlannedKeys.length,
        unplanned_completed_sessions: unplannedKeys.length,
        adherence: plannedKeys.size ? round(completedPlannedKeys.length / plannedKeys.size * 100) : null
    };
};

export const analytics = {
    invalidate: () => {
        index.built = false;
        index.db = null;
        index.modifiedAt = null;
        index.observations = [];
        index.variants = [];
        index.observationsByKey = new Map();
        index.exposuresByKey = new Map();
        index.allExposures = [];
        index.completedSessions = [];
        index.plannedSessions = [];
    },
    exerciseKey: (exercise, catalogs = null) => buildVariantKeyForExercise(
        exercise,
        catalogs || (getDb() ? getDb().catalogs : null)
    ),
    estimate1RM: (load, reps) => {
        if (!valid(load) || !valid(reps)) return null;
        return round(Number(reps) === 1 ? Number(load) : Number(load) * (1 + Number(reps) / 30));
    },
    estimateAdjusted1RM: (load, reps, rir, openEnded = false) => openEnded || !Number.isInteger(rir) || rir < 0 || rir > 3 ? null : analytics.estimate1RM(load, Number(reps) + rir),
    classifyObservation: (set, completed) => {
        if (!completed || !valid(set.load) || !valid(set.reps)) return 'invalid';
        if (set.rir_is_open_ended || set.rir === null || set.rir === undefined || Number(set.reps) > 10) return 'informational';
        if (set.rir === 4 || Number(set.reps) >= 9) return 'low';
        return Number.isInteger(set.rir) && set.rir >= 0 && set.rir <= 3 ? 'high' : 'informational';
    },
    getObservations: (db = getDb()) => perf.time('analytics.observations', () => buildIndex(db).observations),
    getVariants: (db = getDb()) => buildIndex(db).variants,
    exposures: (db = getDb(), exerciseKey = null, bounds = null) => {
        if (bounds === null) return [];
        const idx = buildIndex(db);
        const base = exerciseKey ? (idx.exposuresByKey.get(exerciseKey) || []) : idx.allExposures;
        return analytics.filterPeriod(base, bounds);
    },
    movingTrend: (exposures) => exposures.map((item, indexOffset) => ({ ...item, trend: round(exposures.slice(Math.max(0, indexOffset - 2), indexOffset + 1).reduce((sum, value) => sum + value.adjusted_e1rm, 0) / Math.min(3, indexOffset + 1)), consolidated: indexOffset >= 2 })),
    // [T-04] Un periodo que apunta a una temporada inexistente dejaría la vista
    // vacía (periodBounds → null). Resolvemos siempre a un periodo con datos.
    effectivePeriod: (period, seasons = {}) => {
        const active = Object.values(seasons || {}).some(item => item && !item.end_date);
        if (period === 'active_season' && !active) return 'last_30_days';
        if (typeof period === 'string' && period.startsWith('season:') && !(seasons || {})[period.slice(7)]) return 'all_time';
        return period || 'all_time';
    },
    periodBounds: (period, seasons = {}, now = new Date()) => {
        const today = day(now);
        if (period === 'active_season') { const active = Object.values(seasons).find(item => !item.end_date); return active ? { start: active.start_date, end: today } : null; }
        if (period?.startsWith('season:')) { const season = seasons[period.slice(7)]; return season ? { start: season.start_date, end: season.end_date || today } : null; }
        if (period === 'last_7_days') return { start: day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), end: today };
        if (period === 'last_30_days') return { start: day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), end: today };
        const months = { last_3_months: 3, last_6_months: 6, last_year: 12 }[period];
        return months ? { start: day(subtractNaturalMonths(now, months)), end: today } : { start: null, end: today };
    },
    filterPeriod: (items, bounds) => bounds === null ? [] : items.filter(item => (!bounds.start || item.date >= bounds.start) && (!bounds.end || item.date <= bounds.end)),
    completedSessions: (db, bounds) => {
        const idx = buildIndex(db);
        if (bounds === null) return [];
        return idx.completedSessions.filter(item => (!bounds.start || item.date >= bounds.start) && (!bounds.end || item.date <= bounds.end));
    },
    summarize: (db = getDb(), exerciseKey = null, bounds = analytics.periodBounds('all_time', db.seasons)) => {
        const idx = buildIndex(db);
        const baseObs = exerciseKey ? (idx.observationsByKey.get(exerciseKey) || []) : idx.observations;
        const observations = analytics.filterPeriod(baseObs, bounds);
        const exposures = analytics.filterPeriod(exerciseKey ? (idx.exposuresByKey.get(exerciseKey) || []) : idx.allExposures, bounds);
        const hard = observations.filter(item => item.rir !== null && !item.rir_is_open_ended && item.rir >= 0 && item.rir <= 3);
        const adherence = buildAdherence(idx, bounds);
        const first = exposures[0] || null; const last = exposures[exposures.length - 1] || null; const best = exposures.reduce((winner, item) => !winner || item.adjusted_e1rm > winner.adjusted_e1rm ? item : winner, null);
        return { observations, exposures, reference_e1rm: last?.adjusted_e1rm ?? null, reference_date: last?.date ?? null, reference_confidence: last?.confidence ?? null, first_e1rm: first?.adjusted_e1rm ?? null, last_e1rm: last?.adjusted_e1rm ?? null,
            change: exposures.length > 1 ? round(last.adjusted_e1rm - first.adjusted_e1rm) : null, change_percent: exposures.length > 1 ? round((last.adjusted_e1rm - first.adjusted_e1rm) / first.adjusted_e1rm * 100) : null,
            best_e1rm: best?.adjusted_e1rm ?? null, best_confidence: best?.confidence ?? null, best_date: best?.date ?? null, high_confidence_exposures: exposures.filter(item => item.confidence === 'high').length, tonnage: round(observations.reduce((sum, item) => sum + item.load * item.reps, 0)), reps: observations.reduce((sum, item) => sum + item.reps, 0), registered_sets: observations.length,
            hard_sets: hard.length, average_rir: hard.length ? round(hard.reduce((sum, item) => sum + item.rir, 0) / hard.length) : null,
            ...adherence, completed_session_keys: adherence.completed_planned_session_keys };
    },
    isoWeek: (text) => { const date = new Date(`${text}T12:00:00`); date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); return day(date); },
    weeklyLoad: (db = getDb(), exerciseKey = null, bounds) => {
        if (!bounds) return [];
        const buckets = new Map();
        const idx = buildIndex(db);
        const base = exerciseKey ? (idx.observationsByKey.get(exerciseKey) || []) : idx.observations;
        const observations = analytics.filterPeriod(base, bounds);
        if (!observations.length) return [];
        const start = bounds.start || observations[0].date;
        const end = bounds.end || observations[observations.length - 1].date;
        for (let cursor = new Date(`${analytics.isoWeek(start)}T12:00:00`); cursor <= new Date(`${analytics.isoWeek(end)}T12:00:00`); cursor.setDate(cursor.getDate() + 7)) buckets.set(analytics.isoWeek(day(cursor)), { week: analytics.isoWeek(day(cursor)), tonnage: 0, hard_sets: 0, sets: 0, reps: 0 });
        observations.forEach((item) => { const bucket = buckets.get(analytics.isoWeek(item.date)); if (bucket) { bucket.tonnage += item.load * item.reps; bucket.sets += 1; bucket.reps += item.reps; if (item.rir !== null && !item.rir_is_open_ended && item.rir >= 0 && item.rir <= 3) bucket.hard_sets += 1; } });
        return [...buckets.values()];
    },
    intensityReferences: (db = getDb(), exerciseKey = null, bounds) => {
        const idx = buildIndex(db);
        const base = exerciseKey ? (idx.observationsByKey.get(exerciseKey) || []) : idx.observations;
        const sessions = new Map();
        analytics.filterPeriod(base, bounds).forEach((item) => {
            const key = `${item.exercise_key}:${item.session_key}`;
            if (!sessions.has(key)) sessions.set(key, { exercise_key: item.exercise_key, session_key: item.session_key, date: item.date });
        });
        if (!sessions.size) return new Map();

        // La referencia es el último e1RM calculable estrictamente anterior a la
        // sesión en el histórico completo, no dentro del periodo seleccionado.
        const references = new Map();
        sessions.forEach((session) => {
            const exposures = idx.exposuresByKey.get(session.exercise_key) || [];
            let prior = null;
            for (const exposure of exposures) {
                const before = exposure.date < session.date
                    || (exposure.date === session.date && exposure.session_key < session.session_key);
                if (!before) break;
                prior = exposure;
            }
            references.set(
                `${session.exercise_key}:${session.session_key}`,
                prior?.adjusted_e1rm ?? null
            );
        });
        return references;
    },
    intensityDistribution: (db = getDb(), exerciseKey = null, bounds) => {
        const zones = ['<60%', '60–69%', '70–79%', '80–89%', '≥90%'].map(label => ({ label, reps: 0 }));
        const references = analytics.intensityReferences(db, exerciseKey, bounds);
        const idx = buildIndex(db);
        const base = exerciseKey ? (idx.observationsByKey.get(exerciseKey) || []) : idx.observations;
        analytics.filterPeriod(base, bounds).forEach((item) => {
            const reference = references.get(`${item.exercise_key}:${item.session_key}`);
            if (!reference) return; const ratio = item.load / reference * 100; zones[ratio < 60 ? 0 : ratio < 70 ? 1 : ratio < 80 ? 2 : ratio < 90 ? 3 : 4].reps += item.reps;
        });
        return zones;
    },
    comparableRir: (db = getDb(), exerciseKey = null, bounds) => {
        const idx = buildIndex(db);
        const base = exerciseKey ? (idx.observationsByKey.get(exerciseKey) || []) : idx.observations;
        const exact = analytics.filterPeriod(base, bounds).filter(item => item.rir !== null && !item.rir_is_open_ended && item.rir >= 0 && item.rir <= 3);
        const groups = [];
        [...exact].sort((a, b) => a.date.localeCompare(b.date) || a.session_key.localeCompare(b.session_key) || b.load - a.load).forEach((item) => {
            let group = groups.find(candidate => Math.abs(item.load - candidate.load) / candidate.load <= 0.025);
            if (!group) { group = { load: item.load, items: [], latest: item.date }; groups.push(group); }
            group.items.push(item); if (item.date > group.latest) group.latest = item.date;
        });
        const candidates = groups.map((group) => {
            const perSession = new Map();
            group.items.forEach((item) => { const values = perSession.get(item.session_key) || []; values.push(item); perSession.set(item.session_key, values); });
            const observations = [...perSession.values()].map((items) => ({ ...items[0], load: round(items.reduce((sum, item) => sum + item.load, 0) / items.length), rir: round(items.reduce((sum, item) => sum + item.rir, 0) / items.length) })).sort((a, b) => a.date.localeCompare(b.date) || a.session_key.localeCompare(b.session_key));
            return { load: group.load, latest: group.latest, observations };
        }).filter(group => group.observations.length >= 3).sort((a, b) => b.latest.localeCompare(a.latest) || b.observations.length - a.observations.length || b.load - a.load);
        if (!candidates.length) return null;
        const selected = candidates[0];
        return { load: selected.load, observations: selected.observations, average_rir: round(selected.observations.reduce((sum, item) => sum + item.rir, 0) / selected.observations.length) };
    },
    getExerciseHistory: (exerciseKey) => [...(buildIndex(getDb()).observationsByKey.get(exerciseKey) || [])].reverse(),
    getAllExercises: (db = getDb()) => buildIndex(db).variants,
    getBest1RM: (exerciseKey) => (buildIndex(getDb()).exposuresByKey.get(exerciseKey) || []).reduce((best, item) => (Number.isFinite(item.adjusted_e1rm) && (best === null || item.adjusted_e1rm > best)) ? item.adjusted_e1rm : best, null),
    /**
     * [E.4] Resumen para cada tarjeta del listado de historial. Equivale a
     * `getBest1RM` + `getExerciseHistory`, pero sin copiar ni invertir arrays:
     * antes cada tarjeta duplicaba toda la serie del ejercicio (20 × n copias
     * por pintado) sólo para leer el último valor y la cuenta.
     */
    getExerciseCardSummary: (exerciseKey) => {
        const idx = buildIndex(getDb());
        const observations = idx.observationsByKey.get(exerciseKey) || [];
        const exposures = idx.exposuresByKey.get(exerciseKey) || [];
        let best1RM = null;
        for (const item of exposures) {
            if (Number.isFinite(item.adjusted_e1rm) && (best1RM === null || item.adjusted_e1rm > best1RM)) best1RM = item.adjusted_e1rm;
        }
        return {
            best1RM,
            // `observations` está en orden ascendente: el último es el más reciente
            last: observations.length ? observations[observations.length - 1] : null,
            count: observations.length
        };
    },
    get1RMRecords: (exerciseKey) => {
        const list = buildIndex(getDb()).exposuresByKey.get(exerciseKey) || [];
        let best = null;
        return list.filter(item => {
            if (best !== null && item.adjusted_e1rm <= best) return false;
            best = item.adjusted_e1rm;
            return true;
        }).map((item, i, records) => ({ ...item, value: item.adjusted_e1rm, improvement: i ? round(item.adjusted_e1rm - records[i - 1].adjusted_e1rm) : 0 })).reverse();
    },
    get1RMMonthlySummary: (exerciseKey) => [...(buildIndex(getDb()).exposuresByKey.get(exerciseKey) || []).reduce((months, item) => { const key = item.date.slice(0, 7); if (!months.has(key) || months.get(key).value < item.adjusted_e1rm) months.set(key, { month: key, value: item.adjusted_e1rm, date: item.date, reps: item.reps, load: item.load, confidence: item.confidence }); return months; }, new Map()).values()].reverse(),
    getRecentSets: (exerciseKey, days = 30) => {
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - days);
        return analytics.getExerciseHistory(exerciseKey).filter(item => new Date(`${item.date}T12:00:00`) >= cutoff).map(item => ({ ...item, estimated1RM: item.raw_e1rm, adjusted1RM: item.adjusted_e1rm }));
    },
    exportToCSV: (exerciseKey, period = 'all_time', db = getDb()) => {
        const history = analytics.filterPeriod(buildIndex(db).observationsByKey.get(exerciseKey) || [], analytics.periodBounds(period, db.seasons));
        if (!history.length) return null;
        const esc = value => { const text = String(value ?? ''); return `"${(/^[=+\-@]/.test(text) ? "'" : '') + text.replace(/"/g, '""')}"`; };
        return `Fecha,Variante,Máquina,Set,Reps,Carga,RIR,RIR_Abierto,e1RM_Bruto,e1RM_Ajustado,Confianza,Tonelaje,Notas\n${history.map(item => [item.date,item.exercise_key,item.equipment_name,item.set_index + 1,item.reps,item.load,item.rir ?? '',item.rir_is_open_ended,item.raw_e1rm ?? '',item.adjusted_e1rm ?? '',item.confidence,item.load * item.reps,item.notes].map(esc).join(',')).join('\n')}\n`;
    },
    exportToJSON: (exerciseKey, period = 'all_time', db = getDb()) => {
        const bounds = analytics.periodBounds(period, db.seasons);
        return {
            exercise_key: exerciseKey,
            period: bounds,
            metrics: analytics.summarize(db, exerciseKey, bounds),
            history: analytics.filterPeriod(buildIndex(db).observationsByKey.get(exerciseKey) || [], bounds)
        };
    },
    exportAll1RMs: (db = getDb()) => {
        const variants = analytics.getVariants(db);
        return {
            exported_at: utils.isoNow(),
            total_exercises: variants.length,
            exercises: variants.map(item => ({
                ...item,
                best_1rm: analytics.summarize(db, item.exercise_key).best_e1rm,
                records: analytics.get1RMRecords(item.exercise_key)
            }))
        };
    },
    exportAll1RMsCSV: (db = getDb()) => {
        const variants = analytics.getVariants(db);
        return `Variante,Máquina,Mejor e1RM (kg)\n${variants.map(item => `"${item.exercise_key.replace(/"/g, '""')}","${item.equipment_name.replace(/"/g, '""')}",${analytics.summarize(db, item.exercise_key).best_e1rm ?? ''}`).join('\n')}\n`;
    },
    allTimeBounds: () => ALL_TIME
};

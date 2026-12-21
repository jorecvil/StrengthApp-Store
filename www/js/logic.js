import { entries } from './library.js';
/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE LÓGICA DE NEGOCIO
 * [SEC-08] Lógica de Negocio & Mutaciones
 * ============================================================================
 */

import { utils } from './utils.js';
import { validate } from './validate.js';
import { wakeLock, DB_SCHEMA_VERSION } from './config.js';
import { backup } from './backup.js';
import {
    buildVariantKeyForExercise,
    createCustomExercise,
    createCustomMachine,
    findExerciseEntry,
    findMachineEntry,
    listExerciseCatalog,
    normalizeCatalogKey,
    normalizeExerciseId,
    resolveMachine
} from './exerciseCatalog.js';

let logicModule = null;

async function getLogicDeps() {
    if (!logicModule) {
        const data = await import('./data.js');
        logicModule = {
            getDb: data.getDb,
            setDb: data.setDb,
            getState: data.getState,
            setState: data.setState
        };
    }
    return logicModule;
}

const cloneValue = (value) => JSON.parse(JSON.stringify(value));

const plannedNumber = (value, fallback, min, max) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
};

const exerciseOptions = (catalogs, selectedId = '') => {
    const choices = entries(catalogs, 'exercises').filter(r=>!r.archived || r.id===selectedId);
    const options = choices.map((entry) => ({
        value: entry.id,
        label: entry.group ? `${entry.name} · ${entry.group}` : entry.name
    }));
    if (selectedId && !options.some((option) => option.value === selectedId)) {
        options.unshift({ value: selectedId, label: `${selectedId} (actual)` });
    }
    options.push({ value: '__new_exercise__', label: '➕ Crear nuevo ejercicio' });
    return options;
};

const machineOptions = (catalogs, selectedKey = '', fallback = null) => {
    const choices = entries(catalogs, 'machines').filter(r=>!r.archived || r.id===selectedKey);
    const nameCounts = new Map();
    choices.forEach((entry) => {
        const key = String(entry.name || '').toLowerCase();
        nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
    });
    const options = [{
        value: 'general',
        label: 'Sin máquina'
    }];
    choices.forEach((entry) => {
        if (entry.id === 'general') return;
        const key = String(entry.name || '').toLowerCase();
        const label = nameCounts.get(key) > 1
            ? `${entry.name} (${entry.equipment_csv || entry.name})`
            : entry.name;
        options.push({ value: entry.id, label: entry.id === 'machine' ? `${label} (genérica)` : label });
    });
    if (selectedKey && selectedKey !== 'general' && !options.some((option) => option.value === selectedKey)) {
        const label = fallback?.name || selectedKey;
        options.push({ value: selectedKey, label: `${label} (actual)` });
    }
    options.push({ value: '__new_machine__', label: '➕ Crear nueva máquina' });
    return options;
};

const selectedExerciseEntry = (values, db) => {
    const id = String(values?.canonical_exercise_id || '').trim();
    if (!id || id.startsWith('__')) return null;
    const entry = findExerciseEntry(id, db.catalogs);
    return entry ? {...entry, ...db.catalogs?.library?.prefs?.['exercises:'+id]} : null;
};

const selectedMachineEntry = (values, db) => {
    const key = String(values?.machine_key || '').trim();
    if (!key || key.startsWith('__')) return null;
    if (key === 'general') {
        return { id: 'general', key: 'general', name: 'Sin máquina', equipment_csv: '', custom: false };
    }
    const entry = findMachineEntry(key, db.catalogs);
    if (!entry) return null;
    return { ...entry, ...db.catalogs?.library?.prefs?.['machines:'+key], key: entry.id };
};

const exerciseMetadata = (exerciseEntry, machineEntry, db) => {
    const machineName = machineEntry.key === 'general' ? 'Sin máquina' : machineEntry.name;
    const equipment = machineEntry.key === 'general' ? '' : (machineEntry.equipment_csv || machineEntry.name);
    const exerciseId = buildVariantKeyForExercise({
        canonical_exercise_id: exerciseEntry.id,
        machine_id: machineEntry.key,
        exercise_id: exerciseEntry.id,
        name: exerciseEntry.name,
        machine_name: machineName,
        equipment_csv_name: equipment
    }, { machines:db.catalogs?.machines });
    return {
        machine_id: machineEntry.key,
        canonical_exercise_id: exerciseEntry.id,
        exercise_id: exerciseId,
        name: exerciseEntry.name,
        machine_name: machineName,
        equipment_csv_name: equipment
    };
};

export const logic = {
    // [T-10] El número de semana no puede derivarse del número de claves:
    // tras borrar una semana intermedia el contador retrocedería y duplicaría
    // el número de una semana existente.
    nextWeekNumber: (db) => {
        const numbers = Object.values(db?.weeks || {})
            .map((item) => Number(item?.week?.week_number))
            .filter((value) => Number.isFinite(value));
        return (numbers.length ? Math.max(...numbers) : 0) + 1;
    },
    createManualWeek: async () => {
        const { getDb } = await getLogicDeps();
        const db = getDb();
        const weekNum = logic.nextWeekNumber(db);
        const weekId = utils.uuid();
        const newWeek = {
            week: { week_id: weekId, week_number: weekNum, source: "Manual", modified_at: utils.isoNow() },
            sessions: [],
            generated_at: utils.isoNow()
        };
        db.weeks[weekId] = newWeek;
        utils.save(db, backup.auto);
        const { setDb: sd } = await getLogicDeps();
        sd(db);
        const { ui } = await import('./ui.js');
        ui.toast("✓ Semana creada");
        const { getState, setState } = await getLogicDeps();
        const state = getState();
        setState({ ...state, activeWeekId: weekId });
        const { actions } = await import('./actions.js');
        actions.openWeek(weekId);
    },
    addSessionToWeek: async (weekId) => {
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        const week = db.weeks[weekId];
        if (!week) return;
        const nextSessionNum = week.sessions.length + 1;
        const sessionId = `dia_${nextSessionNum}_${utils.uuid().slice(-6)}`;
        const newSession = {
            session_id: sessionId,
            title: "Nueva Sesión Ad-Hoc",
            goal_summary: "Sesión añadida manualmente",
            estimated_duration_min: 45,
            session_completion: { status: 'pending', started_at: null, completed_at: null },
            scheduled_date: null,
            session_notes: "",
            exercises: [],
            modified_at: utils.isoNow()
        };
        week.sessions.push(newSession);
        week.modified_at = utils.isoNow();
        utils.save(db, backup.auto);
        setDb(db);
        const { ui } = await import('./ui.js');
        ui.toast("✓ Sesión añadida");
        ui.render();
    },
    createWeekFromImport: async (cleanWeekObj, actions, catalogs) => {
        const weekId = cleanWeekObj.week.week_id;
        const { mergeEngine } = await import('./merge.js');
        const { ui } = await import('./ui.js');
        const result = await mergeEngine.startDataMerge({
            weeks: { [weekId]: cleanWeekObj }, catalogs, planImport:true
        }, actions, (msg) => ui.toast(msg));
        if (result === false) throw new Error('Almacenamiento lleno');
        return weekId;
    },
    getWeek: async (id) => {
        const { getDb } = await getLogicDeps();
        const db = getDb();
        return db.weeks[id];
    },
    getSession: async (wId, sId) => {
        const { getDb } = await getLogicDeps();
        const db = getDb();
        return db.weeks[wId]?.sessions?.find(s => s.session_id === sId);
    },
    buildSessionExport: async (wId, sId) => {
        const week = await logic.getWeek(wId);
        const session = await logic.getSession(wId, sId);
        if (!week || !session) throw new Error('Sesión no encontrada');
        return {
            payload_type: 'session',
            schema_version: DB_SCHEMA_VERSION,
            exported_at: utils.isoNow(),
            source_week: {
                week_id: week.week.week_id,
                week_number: week.week.week_number
            },
            session: cloneValue(session)
        };
    },
    importSessionIntoWeek: async (cleanSession, targetWeekId, options = {}) => {
        if (!cleanSession || typeof cleanSession !== 'object' || Array.isArray(cleanSession)) {
            throw new Error('Día no válido');
        }
        const { getDb, setDb } = await getLogicDeps();
        const db = cloneValue(getDb());
        if (!db.weeks || typeof db.weeks !== 'object') db.weeks = {};
        const now = utils.isoNow();
        let weekId = targetWeekId;
        let createdWeek = false;
        let target = weekId && weekId !== '__new__' ? db.weeks[weekId] : null;

        if (!target) {
            weekId = utils.uuid();
            target = {
                week: {
                    week_id: weekId,
                    week_number: logic.nextWeekNumber(db),
                    source: 'Importado',
                    notes: '',
                    modified_at: now
                },
                sessions: [],
                generated_at: now
            };
            db.weeks[weekId] = target;
            createdWeek = true;
        }
        if (!Array.isArray(target.sessions)) target.sessions = [];

        const copy = cloneValue(cleanSession);
        if (Object.prototype.hasOwnProperty.call(options, 'scheduledDate')) {
            copy.scheduled_date = options.scheduledDate || null;
        }
        copy.modified_at = now;
        let sessionId = copy.session_id || utils.uuid();

        if (options.mode === 'replace') {
            const replaceId = options.replaceSessionId || copy.session_id;
            const index = target.sessions.findIndex((session) => session.session_id === replaceId);
            if (index < 0) throw new Error('No existe la sesión de destino que se quiere reemplazar');
            sessionId = target.sessions[index].session_id;
            copy.session_id = sessionId;
            target.sessions[index] = copy;
        } else {
            if (target.sessions.some((session) => session.session_id === sessionId)) {
                sessionId = utils.uuid();
                copy.session_id = sessionId;
            }
            target.sessions.push(copy);
        }

        target.modified_at = now;
        if (target.week) target.week.modified_at = now;
        if (!utils.save(db, backup.auto,true)) throw new Error('No se ha podido guardar la sesión');
        setDb(db);
        return { weekId, sessionId, createdWeek };
    },
    getExercise: async (wId, sId, exId) => {
        const session = await logic.getSession(wId, sId);
        return session?.exercises.find(e => e.exercise_id === exId);
    },
    getResolvedPlan: (ex) => {
        if (!ex) return [];
        if (ex.override) {
            const sets = [];
            for (let i = 0; i < ex.override.planned_sets; i++) {
                sets.push({ set_index: i, reps: ex.override.planned_reps, load: ex.override.planned_load, unit: 'kg', source: 'override' });
            }
            return sets;
        }
        if (ex.baseline && ex.baseline.set_plan && Array.isArray(ex.baseline.set_plan)) {
            return ex.baseline.set_plan.map(s => ({ ...s, source: 'baseline' }));
        }
        if (ex.baseline && ex.baseline.planned_sets) {
            const sets = [];
            for(let i=0; i<ex.baseline.planned_sets; i++) {
                sets.push({ set_index: i, reps: ex.baseline.planned_reps, load: ex.baseline.planned_load, unit: 'kg', source: 'baseline_flat'});
            }
            return sets;
        }
        return [];
    },
    startSession: async (wId, sId) => {
        const s = await logic.getSession(wId, sId);
        if (s && s.session_completion.status === 'pending') {
            s.session_completion.status = 'in_progress';
            s.session_completion.started_at = utils.isoNow();
            s.modified_at = utils.isoNow();
            const { getDb, setDb } = await getLogicDeps();
            const db = getDb();
            utils.save(db, backup.auto);
            setDb(db);
            await wakeLock.request();
        }
    },
    finishSession: async (wId, sId) => {
        const s = await logic.getSession(wId, sId);
        if (s?.session_completion.status !== 'in_progress') return null;
        s.session_completion.status = 'completed';
        s.session_completion.completed_at = utils.isoNow();
        s.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        await wakeLock.release();
        return logic.generateReport(wId, sId);
    },
    // [T-31] Reabrir una sesión cerrada para corregir una serie o una nota.
    // Conserva started_at y limpia completed_at para que la adherencia y el
    // reporte se recalculen con el nuevo modified_at.
    reopenSession: async (wId, sId) => {
        const session = await logic.getSession(wId, sId);
        if (!session || session.session_completion.status !== 'completed') return null;
        session.session_completion.status = 'in_progress';
        session.session_completion.completed_at = null;
        session.session_completion.started_at = session.session_completion.started_at || utils.isoNow();
        session.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        return session;
    },
    updateSet: async (wId, sId, exId, setIndex, data) => {
        // [AUD26-1/F-2] Una sesión completada es de solo lectura (invariante
        // T-11): deleteSet/insertSet/toggleComplete ya la protegían; updateSet
        // permitía mutar reps/carga/RIR/notas en silencio y falsear e1RM,
        // récords y adherencia de sesiones cerradas.
        const sessionForGuard = await logic.getSession(wId, sId);
        if (sessionForGuard?.session_completion?.status === 'completed') {
            const { ui } = await import('./ui.js');
            ui.toast('🔒 La sesión está completada; reábrela para editarla');
            return false; // [REVISIÓN UI 2026-12/MEDIA-1] contrato booleano
        }
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return false; // [REVISIÓN UI 2026-12/MEDIA-1] contrato booleano
        while(ex.execution.sets.length <= setIndex) {
            ex.execution.sets.push({ reps: null, load: null, rir: null, rir_is_open_ended: false, notes: "" });
        }
        const set = ex.execution.sets[setIndex];
        if (data.reps !== undefined) {
            // [AUD26-1/U-11] Parsing con coma/punto decimal (teclado es-ES).
            const repsVal = utils.parseDecimal(data.reps);
            if (repsVal === null) {
                set.reps = null;
            } else {
                // [AUD26-1/U-13] Clamp al mismo rango que applyFlatOverride:
                // antes cualquier parseFloat pasaba ("5000" reps se guardaba
                // sin queja y falseaba e1RM/adherencia).
                const clamped = Math.min(200, Math.max(1, repsVal));
                if (clamped !== repsVal) {
                    const { ui: uiMod } = await import('./ui.js');
                    uiMod.toast(`⚠️ Reps ajustadas al rango 1-200 (${clamped})`);
                }
                set.reps = clamped;
            }
        }
        if (data.load !== undefined) {
            const loadVal = utils.parseDecimal(data.load);
            if (loadVal === null) {
                set.load = null;
            } else {
                const clamped = Math.min(2000, Math.max(0, loadVal));
                if (clamped !== loadVal) {
                    const { ui: uiMod } = await import('./ui.js');
                    uiMod.toast(`⚠️ Carga ajustada al rango 0-2000 kg (${clamped})`);
                }
                set.load = clamped;
            }
        }
        if (data.rir !== undefined) {
            const rir = data.rir === null || data.rir === '' ? null : Number(data.rir);
            if (rir !== null && (!Number.isInteger(rir) || rir < 0 || rir > 4)) throw new Error('RIR inválido');
            set.rir = rir;
            set.rir_is_open_ended = rir === 4 && Boolean(data.rir_is_open_ended);
        } else if (data.rir_is_open_ended !== undefined) {
            set.rir_is_open_ended = set.rir === 4 && Boolean(data.rir_is_open_ended);
        }
        if (data.notes !== undefined) set.notes = validate.string(data.notes, 500);
        // [AUD26-1/U-14] Preservar el cierre original: sobrescribir completed_at
        // en cada edición corrompía la adherencia (editar la serie de ayer la
        // fechan a hoy). Solo se estampa la primera vez.
        if (!set.completed_at) set.completed_at = utils.isoNow();
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        return true; // [REVISIÓN UI 2026-12/MEDIA-1] contrato booleano: guardado confirmado
    },
    updateExerciseNote: async (wId, sId, exId, text) => {
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return;
        ex.notes = validate.string(text, 2000);
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
    },
    updateSessionNote: async (wId, sId, text) => {
        const s = await logic.getSession(wId, sId);
        if (!s) return;
        s.session_notes = validate.string(text, 2000);
        s.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
    },
    updateScheduledDate: async (wId, sId, date) => {
        const session = await logic.getSession(wId, sId);
        const raw = typeof date === 'string' ? date.trim() : '';
        const cleanDate = raw ? validate.date(raw) : null;
        if (!session || (raw && !cleanDate)) throw new Error('Fecha programada inválida');
        session.scheduled_date = cleanDate;
        session.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
    },
    addSet: async (wId, sId, exId) => {
        // [AUD26-1/F-2] Misma guarda de sesión completada que deleteSet/insertSet.
        const sessionForGuard = await logic.getSession(wId, sId);
        if (sessionForGuard?.session_completion?.status === 'completed') {
            const { ui } = await import('./ui.js');
            ui.toast('🔒 La sesión está completada; reábrela para editarla');
            return;
        }
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return;
        // [C.1] Serie nueva sin registrar: reps/load en null para que la fila
        // se pinte como pendiente (○) y muestre los valores del plan. Con
        // reps: 0 la fila aparecía ya completada (✔).
        ex.execution.sets.push({ reps: null, load: null, rir: null, rir_is_open_ended: false, notes: "", is_extra: true, completed_at: null });
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        const { ui } = await import('./ui.js');
        ui.render();
    },
    // [T-30] Borrado de una serie con posibilidad de deshacer. Devuelve la
    // serie eliminada para que la acción pueda restaurarla en su posición.
    deleteSet: async (wId, sId, exId, setIndex) => {
        const session = await logic.getSession(wId, sId);
        if (session?.session_completion?.status === 'completed') return null;
        const ex = await logic.getExercise(wId, sId, exId);
        const index = Number(setIndex);
        if (!ex || !Number.isInteger(index) || index < 0 || index >= ex.execution.sets.length) return null;
        ex.execution.sets.filter(s=>!s.is_extra).forEach((set,i)=>{ set.plan_index ??= i; });
        const [removed] = ex.execution.sets.splice(index, 1);
        ex.execution.sets.forEach((set, i) => { set.set_index = i; });
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        return removed;
    },
    insertSet: async (wId, sId, exId, setIndex, setData) => {
        const session = await logic.getSession(wId, sId);
        if (session?.session_completion?.status === 'completed') return false;
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex || !setData) return false;
        const requested = Number(setIndex);
        const index = Number.isInteger(requested)
            ? Math.max(0, Math.min(requested, ex.execution.sets.length))
            : ex.execution.sets.length;
        ex.execution.sets.splice(index, 0, { ...setData, set_index: index });
        ex.execution.sets.forEach((set, i) => { set.set_index = i; });
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        return true;
    },
    applyFlatOverride: async (wId, sId, exId, sets, reps, load) => {
        try {
            const ex = await logic.getExercise(wId, sId, exId);
            if (!ex) return;
            const validSets = validate.number(sets, 1, 50, 'Sets');
            const validReps = validate.number(reps, 1, 200, 'Reps');
            const validLoad = validate.number(load, 0, 2000, 'Carga');
            ex.override = { planned_sets: validSets, planned_reps: validReps, planned_load: validLoad };
            ex.modified_at = utils.isoNow();
            const { getDb, setDb } = await getLogicDeps();
            const db = getDb();
            utils.save(db, backup.auto);
            setDb(db);
            const { ui } = await import('./ui.js');
            ui.toast('✓ Plan actualizado');
            ui.render();
        } catch(e) {
            console.warn('Error al aplicar override:', e);
            const { ui } = await import('./ui.js');
            ui.toast(`⚠️ ${e.message}`);
        }
    },
    toggleComplete: async (wId, sId, exId) => {
        // [T-11] Una sesión finalizada es de solo lectura: cambiar el estado
        // de un ejercicio después falsearía el reporte y la analítica.
        const session = await logic.getSession(wId, sId);
        if (session?.session_completion?.status === 'completed') {
            const { ui } = await import('./ui.js');
            ui.toast('🔒 La sesión está completada; reábrela para editarla');
            return;
        }
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return;
        ex.completion.status = ex.completion.status === 'completed' ? 'pending' : 'completed';
        ex.completion.completed_at = ex.completion.status === 'completed' ? utils.isoNow() : null;
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        const { ui } = await import('./ui.js');
        const completed=ex.completion.status==='completed';
        if (!completed) await ui.render();
        return completed;
    },
    openAddExerciseForm: async (wId, sId, preset = {}) => {
        const { getDb } = await getLogicDeps();
        const db = getDb();
        const catalogs = db.catalogs || { exercises: {}, machines: {} };
        const selectedExercise = String(preset.canonical_exercise_id || '');
        const selectedMachine = String(preset.machine_key || '');
        const { ui } = await import('./ui.js');
        await ui.openForm({
            formId: 'add_exercise',
            title: 'Añadir ejercicio',
            submitLabel: 'Añadir',
            fields: [
                { name: 'weekId', type: 'text', value: wId, hidden: true },
                { name: 'sessionId', type: 'text', value: sId, hidden: true },
                {
                    name: 'canonical_exercise_id',
                    label: 'Ejercicio',
                    type: 'select',
                    required: true,
                    value: selectedExercise,
                    options: [{ value: '', label: '— Elegir ejercicio —' }, ...exerciseOptions(catalogs, selectedExercise)]
                },
                {
                    name: 'machine_key',
                    label: 'Máquina',
                    type: 'select',
                    required: true,
                    value: selectedMachine,
                    options: [{ value: '', label: '— Elegir máquina —' }, ...machineOptions(catalogs, selectedMachine)]
                },
                { name: 'planned_sets', label: 'Series planificadas', type: 'number', required: true, min: 1, max: 50, value: String(plannedNumber(preset.planned_sets, 3, 1, 50)) },
                { name: 'planned_reps', label: 'Reps planificadas', type: 'number', required: true, min: 1, max: 200, value: String(plannedNumber(preset.planned_reps, 10, 1, 200)) },
                { name: 'planned_load', label: 'Carga planificada (kg)', type: 'number', required: true, min: 0, max: 2000, value: String(plannedNumber(preset.planned_load, 10, 0, 2000)) }
            ]
        });
    },
    openCreateCatalogForm: async (kind, values = {}) => {
        const { ui } = await import('./ui.js');
        const hiddenContext = [
            { name: 'weekId', type: 'text', value: values.weekId || '', hidden: true },
            { name: 'sessionId', type: 'text', value: values.sessionId || '', hidden: true },
            { name: 'planned_sets', type: 'text', value: values.planned_sets ?? '3', hidden: true },
            { name: 'planned_reps', type: 'text', value: values.planned_reps ?? '10', hidden: true },
            { name: 'planned_load', type: 'text', value: values.planned_load ?? '10', hidden: true }
        ];
        if (kind === 'machine') {
            await ui.openForm({
                formId: 'create_catalog_machine',
                title: 'Crear máquina',
                submitLabel: 'Crear y continuar',
                fields: [
                    ...hiddenContext,
                    { name: 'canonical_exercise_id', type: 'text', value: values.canonical_exercise_id || '', hidden: true },
                    { name: 'name', label: 'Nombre de la máquina', type: 'text', required: true, maxLength: 100, placeholder: 'Ej: Polea alta' }
                ]
            });
            return;
        }
        await ui.openForm({
            formId: 'create_catalog_exercise',
            title: 'Crear ejercicio',
            submitLabel: 'Crear y continuar',
            fields: [
                ...hiddenContext,
                { name: 'machine_key', type: 'text', value: values.machine_key || '', hidden: true },
                { name: 'name', label: 'Nombre del ejercicio', type: 'text', required: true, maxLength: 100, placeholder: 'Ej: Press de pecho' },
                { name: 'group', label: 'Grupo muscular (opcional)', type: 'text', maxLength: 50, placeholder: 'Ej: pecho' },
                { name: 'pattern', label: 'Patrón (opcional)', type: 'text', maxLength: 50, placeholder: 'Ej: empuje_horizontal' }
            ]
        });
    },
    createCatalogExercise: async (values) => {
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        if (!db.catalogs) db.catalogs = { exercises: {}, machines: {} };
        const result = createCustomExercise(values.name, values.group, values.pattern, db.catalogs);
        utils.save(db, backup.auto);
        setDb(db);
        await logic.openAddExerciseForm(values.weekId, values.sessionId, {
            canonical_exercise_id: result.entry.id,
            machine_key: values.machine_key,
            planned_sets: values.planned_sets,
            planned_reps: values.planned_reps,
            planned_load: values.planned_load
        });
        return { reopened: true, created: result.created };
    },
    createCatalogMachine: async (values) => {
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        if (!db.catalogs) db.catalogs = { exercises: {}, machines: {} };
        const result = createCustomMachine(values.name, db.catalogs);
        utils.save(db, backup.auto);
        setDb(db);
        await logic.openAddExerciseForm(values.weekId, values.sessionId, {
            canonical_exercise_id: values.canonical_exercise_id,
            machine_key: result.entry.id,
            planned_sets: values.planned_sets,
            planned_reps: values.planned_reps,
            planned_load: values.planned_load
        });
        return { reopened: true, created: result.created };
    },
    addNewExerciseToSession: async (wId, sId, input) => {
        if (input === undefined) {
            await logic.openAddExerciseForm(wId, sId);
            return;
        }
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        if (!db.catalogs) db.catalogs = { exercises: {}, machines: {} };
        const s = await logic.getSession(wId, sId);
        if (!s) throw new Error('Sesión no encontrada');

        let values = (typeof input === 'string') ? { name: input, machine_key: 'general' } : { ...input };
        if (values.canonical_exercise_id === '__new_exercise__') {
            await logic.openCreateCatalogForm('exercise', { ...values, weekId: wId, sessionId: sId });
            return { reopened: true };
        }
        if (values.machine_key === '__new_machine__') {
            await logic.openCreateCatalogForm('machine', { ...values, weekId: wId, sessionId: sId });
            return { reopened: true };
        }

        let exerciseEntry = selectedExerciseEntry(values, db);
        if (!exerciseEntry && values.name) {
            const cleanName = validate.string(values.name, 100, 'name', '');
            const normalized = normalizeCatalogKey(cleanName);
            exerciseEntry = listExerciseCatalog(db.catalogs)
                .find((entry) => normalizeCatalogKey(entry.name) === normalized) || null;
            if (!exerciseEntry) {
                exerciseEntry = createCustomExercise(cleanName, '', '', db.catalogs).entry;
            }
            values = { ...values, canonical_exercise_id: exerciseEntry.id, machine_key: values.machine_key || 'general' };
        }
        if (!exerciseEntry) throw new Error('Elige un ejercicio del catálogo');

        const machineEntry = selectedMachineEntry(values, db);
        if (!machineEntry) throw new Error('Elige una máquina o "Sin máquina"');

        const metadata = exerciseMetadata(exerciseEntry, machineEntry, db);
        const duplicate = (s.exercises || []).find((exercise) => (
            buildVariantKeyForExercise(exercise, db.catalogs) === metadata.exercise_id
        ));
        if (duplicate) throw new Error('Ese ejercicio y máquina ya están en la sesión');

        const newEx = {
            ...metadata,
            recommendations: "",
            baseline: {
                planned_sets: plannedNumber(values.planned_sets, 3, 1, 50),
                planned_reps: plannedNumber(values.planned_reps, 10, 1, 200),
                planned_load: plannedNumber(values.planned_load, 10, 0, 2000)
            },
            override: null,
            execution: { sets: [] },
            completion: { status: 'pending', completed_at: null },
            notes: "",
            modified_at: utils.isoNow()
        };
        if (!Array.isArray(s.exercises)) s.exercises = [];
        s.exercises.push(newEx);
        s.modified_at = utils.isoNow();
        utils.save(db, backup.auto);
        setDb(db);
        const { ui } = await import('./ui.js');
        ui.render();
        ui.toast("✓ Ejercicio añadido");
        return { added: true };
    },
    editSession: async (wId, sId, values) => {
        const s = await logic.getSession(wId, sId);
        if (!s) throw new Error('Sesión no encontrada');
        s.title = validate.string(values.title, 100, 'title', 'Entreno');
        s.goal_summary = validate.string(values.goal_summary, 500, 'goal_summary', '');
        s.scheduled_date = validate.date(values.scheduled_date);
        const duration = parseInt(values.estimated_duration_min, 10);
        s.estimated_duration_min = (!isNaN(duration) && duration >= 1 && duration <= 600) ? duration : 45;
        s.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        const { ui } = await import('./ui.js');
        ui.render();
    },
    editExercise: async (wId, sId, exId, values = {}) => {
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) throw new Error('Ejercicio no encontrado');
        const s = await logic.getSession(wId, sId);
        if (!s) throw new Error('Sesión no encontrada');
        if (s.session_completion?.status==='completed') throw new Error('Reabre la sesión para cambiar de equipo.');
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        if (!db.catalogs) db.catalogs = { exercises: {}, machines: {} };

        // Compatibilidad con llamadas antiguas que sólo editaban nombre.
        if (!values.canonical_exercise_id && values.name !== undefined && !values.machine_key) {
            ex.name = validate.string(values.name, 100, 'name', ex.name);
            ex.recommendations = validate.string(values.recommendations, 500, 'recommendations', '');
            ex.modified_at = utils.isoNow();
            utils.save(db, backup.auto);
            setDb(db);
            const { ui } = await import('./ui.js');
            ui.render();
            return ex.exercise_id;
        }

        const currentCanonical = ex.canonical_exercise_id || normalizeExerciseId(ex.exercise_id);
        const requestedCanonical = values.canonical_exercise_id || currentCanonical;
        let exerciseEntry = selectedExerciseEntry({ canonical_exercise_id: requestedCanonical }, db);
        if (!exerciseEntry && requestedCanonical === currentCanonical) {
            exerciseEntry = { id: currentCanonical, name: ex.name, group: '', pattern: '', custom: false };
        }
        if (!exerciseEntry) throw new Error('Elige un ejercicio del catálogo');

        const currentMachine = resolveMachine(ex, db.catalogs);
        const requestedMachine = values.machine_key || currentMachine.key;
        let machineEntry = selectedMachineEntry({ machine_key: requestedMachine }, db);
        if (!machineEntry && requestedMachine === currentMachine.key) machineEntry = currentMachine;
        if (!machineEntry) throw new Error('Elige una máquina o "Sin máquina"');

        const metadata = exerciseMetadata(exerciseEntry, machineEntry, db);
        const collision = (s.exercises || []).find((other) => (
            other !== ex && buildVariantKeyForExercise(other, db.catalogs) === metadata.exercise_id
        ));
        if (collision) throw new Error('Ya existe esa variante en la sesión; no se han cambiado las series');

        const rawCatalog={machines:db.catalogs?.machines};
        const before=buildVariantKeyForExercise(ex,rawCatalog);
        if (metadata.exercise_id !== before) {
            ex.original_variant ||= before;
            for (const set of ex.execution?.sets || []) {
                if (set.reps>0 && !set.variant) {
                    set.variant=before;
                    set.equipment_id=currentMachine.key;
                    set.equipment_name=currentMachine.name;
                }
            }
        }
        Object.assign(ex, metadata);
        ex.recommendations = validate.string(values.recommendations, 500, 'recommendations', ex.recommendations || '');
        ex.modified_at = utils.isoNow();
        s.modified_at = utils.isoNow();
        utils.save(db, backup.auto);
        setDb(db);
        const { ui } = await import('./ui.js');
        if (!values.quickSwitch) ui.render();
        ui.toast('✓ Ejercicio actualizado');
        return ex.exercise_id;
    },
    deleteExercise: async (wId, sId, exId) => {
        const s = await logic.getSession(wId, sId);
        if (!s) return;
        const idx = s.exercises.findIndex(e => e.exercise_id === exId);
        if (idx === -1) return;
        s.exercises.splice(idx, 1);
        s.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
    },
    updateExerciseRecommendations: async (wId, sId, exId, text) => {
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return;
        ex.recommendations = validate.string(text, 500);
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
    },
    duplicateSet: async (wId, sId, exId, setIndex) => {
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return;
        const source = ex.execution.sets[setIndex];
        if (!source) return;
        const copy = {
            set_index: ex.execution.sets.length,
            reps: source.reps,
            load: source.load,
            rir: source.rir ?? null,
            rir_is_open_ended: Boolean(source.rir_is_open_ended),
            notes: source.notes || "",
            completed_at: null,
            is_extra: true
        };
        ex.execution.sets.splice(setIndex + 1, 0, copy);
        ex.execution.sets.forEach((st, i) => { st.set_index = i; });
        ex.modified_at = utils.isoNow();
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        utils.save(db, backup.auto);
        setDb(db);
        const { ui } = await import('./ui.js');
        ui.toast('✓ Serie duplicada');
        ui.render();
    },
    generateReport: async (wId, sId) => {
        const w = await logic.getWeek(wId);
        const s = await logic.getSession(wId, sId);
        return {
            schema_version: DB_SCHEMA_VERSION,
            week_ref: w ? w.week : null,
            session_result: s,
            export_meta: { date: utils.isoNow() }
        };
    },
    deleteWeek: async (id) => {
        const w = await logic.getWeek(id);
        if (!w) return;
        const { ui } = await import('./ui.js');
        const hasCompleted = w.sessions.some(s => s.session_completion.status === 'completed');
        const message = hasCompleted
            ? `⚠️ La semana ${w.week.week_number} tiene sesiones completadas.\n\n¿Borrar de todos modos?`
            : `¿Borrar la semana ${w.week.week_number}?`;
        const ok = await ui.confirm({
            title: 'Borrar semana',
            message,
            confirmText: 'Borrar',
            danger: true
        });
        if (!ok) return;
        const { getDb, setDb } = await getLogicDeps();
        const db = getDb();
        delete db.weeks[id];
        utils.save(db, backup.auto);
        setDb(db);
        const { actions } = await import('./actions.js');
        actions.goHome();
        ui.toast('✓ Semana eliminada');
    },
    getNextExercise: async (wId, sId, currentExId) => {
        const s = await logic.getSession(wId, sId);
        if (!s) return null;
        const currentIdx = s.exercises.findIndex(e => e.exercise_id === currentExId);
        if (currentIdx === -1 || currentIdx === s.exercises.length - 1) return null;
        return s.exercises[currentIdx + 1];
    },
    createSeason: async (input) => {
        const { getDb, setDb } = await getLogicDeps();
        const { seasons } = await import('./seasons.js');
        const db = getDb();
        const season = seasons.create(db, input);
        utils.save(db, backup.auto);
        setDb(db);
        return season;
    },
    prepareSeasonCreate: async (input) => {
        const { getDb } = await getLogicDeps();
        const { seasons } = await import('./seasons.js');
        return seasons.prepareCreate(getDb(), input);
    },
    applySeasonCreate: async (prepared) => {
        const { getDb, setDb } = await getLogicDeps();
        const { seasons } = await import('./seasons.js');
        const db = getDb();
        const season = seasons.applyCreate(db, prepared);
        utils.save(db, backup.auto);
        setDb(db);
        return season;
    },
    closeSeason: async (seasonId, endDate) => {
        const { getDb, setDb } = await getLogicDeps();
        const { seasons } = await import('./seasons.js');
        const db = getDb();
        const season = seasons.close(db, seasonId, endDate);
        utils.save(db, backup.auto);
        setDb(db);
        return season;
    },
    updateSeason: async (seasonId, input) => {
        const { getDb, setDb } = await getLogicDeps();
        const { seasons } = await import('./seasons.js');
        const db = getDb();
        const season = seasons.update(db, seasonId, input);
        utils.save(db, backup.auto);
        setDb(db);
        return season;
    },
    deleteSeason: async (seasonId) => {
        const { getDb, setDb } = await getLogicDeps();
        const { seasons } = await import('./seasons.js');
        const db = getDb();
        seasons.remove(db, seasonId);
        utils.save(db, backup.auto);
        setDb(db);
    }
};

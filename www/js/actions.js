/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE ACCIONES
 * [SEC-10] Controladores de Eventos & Acciones
 * ============================================================================
 */

import { MAX_IMPORT_BYTES } from './config.js';
import { utils } from './utils.js';
import { validate } from './validate.js';
import { backup } from './backup.js';
import { analytics } from './analytics.js';
import { mergeEngine } from './merge.js';
import { logic } from './logic.js';
import { importPayload } from './importPayload.js';
import { scheduling } from './scheduling.js';
import {
    MACHINE_CATALOG,
    listExerciseCatalog,
    listMachineCatalog,
    normalizeExerciseId,
    resolveMachine
} from './exerciseCatalog.js';
import { getState, setState } from './data.js';
import { restTimer } from './restTimer.js';

let pendingImportWeek = null;
let pendingImportSession = null;

// [F6] La agenda del preview es sólo una propuesta: se aplica al confirmar.
const buildScheduleState = (sessions, overrides = {}) => {
    const list = Array.isArray(sessions) ? sessions : [];
    const hasGaps = list.some(session => !validate.date(session?.scheduled_date));
    const enabled = overrides.enabled === undefined ? hasGaps : Boolean(overrides.enabled);
    const startDate = validate.date(overrides.startDate) ? overrides.startDate : scheduling.today();
    const cadenceDays = Number.isFinite(Number(overrides.cadenceDays))
        ? Math.min(3, Math.max(1, Math.round(Number(overrides.cadenceDays))))
        : scheduling.defaultCadence(list);
    const preservedCount = list.filter(session => validate.date(session?.scheduled_date)).length;
    if (!enabled) {
        return {
            enabled: false,
            startDate,
            cadenceDays,
            preservedCount,
            assignedCount: 0,
            rows: list.map((session, index) => ({
                title: session.title || session.session_id || `Día ${index + 1}`,
                date: session.scheduled_date || '',
                preserved: Boolean(validate.date(session?.scheduled_date)),
                completed: session.session_completion?.status === 'completed'
            }))
        };
    }
    const preview = scheduling.preview(list, { startDate, cadenceDays });
    return {
        enabled: true,
        startDate,
        cadenceDays,
        preservedCount: preview.preservedCount,
        assignedCount: preview.assignedCount,
        rows: preview.rows
    };
};
// [T-30] Última serie borrada en esta sesión de la app. Vive en memoria: el
// botón "Deshacer" del toast solo tiene sentido mientras seguimos en la vista.
let lastDeletedSet = null;

// Helper para los flujos de pegado: si la Web Clipboard API falla o el
// portapapeles está vacío, llevamos al usuario al textarea para que use
// el menú "Pegar" del sistema (mantener pulsado).
const ui_focusAndGuide = async (ta, message) => {
    const { ui } = await import('./ui.js');
    ui.toast(message);
    if (ta) {
        try { ta.focus({ preventScroll: true }); } catch (_e) {
            try { ta.focus(); } catch (_ignored) { /* noop */ }
        }
        try { ta.select(); } catch (_e) { /* noop */ }
    }
};

// [F1] Un único lector de archivos para semana y backup. Evita carreras
// cuando el usuario elige un segundo archivo antes de que termine el primero.
const FILE_READ_TOKENS = new WeakMap();

const resetFileInput = (input) => {
    try { input.value = ''; } catch (_e) { /* noop */ }
};

const readFileText = (file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(String(event?.target?.result ?? reader.result ?? ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.onabort = () => reject(new Error('Lectura cancelada'));
    try {
        reader.readAsText(file);
    } catch (error) {
        reject(error);
    }
});

const loadFileIntoTextarea = async (input, { targetId, maxBytes, label }) => {
    const file = input?.files?.[0];
    if (!file) return { ok: false, reason: 'empty' };

    const token = Symbol('file-read');
    FILE_READ_TOKENS.set(input, token);
    const isCurrent = () => FILE_READ_TOKENS.get(input) === token;
    const reset = () => {
        if (isCurrent()) resetFileInput(input);
    };

    if (file.size > maxBytes) {
        reset();
        const { ui } = await import('./ui.js');
        ui.toast(`⚠️ El ${label} excede el tamaño máximo (${(file.size / 1024 / 1024).toFixed(1)} MB)`);
        return { ok: false, reason: 'too-large' };
    }

    let text;
    try {
        text = await readFileText(file);
    } catch (error) {
        reset();
        const { ui } = await import('./ui.js');
        ui.toast('⚠️ Error al leer archivo');
        return { ok: false, reason: 'read-error', error };
    }

    if (!isCurrent()) return { ok: false, reason: 'superseded' };
    reset();

    const target = document.getElementById(targetId);
    if (!target) {
        const { ui } = await import('./ui.js');
        ui.toast('⚠️ La ventana de importación se cerró');
        return { ok: false, reason: 'no-target' };
    }

    target.value = text;
    const { ui } = await import('./ui.js');
    ui.toast('✓ Archivo cargado');
    return { ok: true, text };
};

const CLIPBOARD_TIMEOUT_MS = 1500;

const readClipboardText = async (ta) => {
    const clipboard = globalThis.navigator?.clipboard;
    if (!clipboard || typeof clipboard.readText !== 'function') {
        await ui_focusAndGuide(ta, '⚠️ Mantén pulsado el área y elige Pegar');
        return null;
    }

    let timer;
    try {
        const text = await Promise.race([
            clipboard.readText(),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('timeout')), CLIPBOARD_TIMEOUT_MS);
            })
        ]);
        return typeof text === 'string' ? text : '';
    } catch (error) {
        console.warn('Error al leer portapapeles:', error);
        await ui_focusAndGuide(ta, '⚠️ Mantén pulsado el área y elige Pegar');
        return null;
    } finally {
        clearTimeout(timer);
    }
};

const pasteIntoTextarea = async ({ targetId, emptyMessage, successMessage }) => {
    const ta = document.getElementById(targetId);
    if (!ta) {
        const { ui } = await import('./ui.js');
        ui.toast('⚠️ La ventana de importación se cerró');
        return { ok: false, reason: 'no-target' };
    }

    const text = await readClipboardText(ta);
    if (text === null) return { ok: false, reason: 'clipboard-error' };
    if (text.trim() === '') {
        await ui_focusAndGuide(ta, emptyMessage);
        return { ok: false, reason: 'empty' };
    }

    ta.value = text;
    const { ui } = await import('./ui.js');
    ui.toast(successMessage);
    return { ok: true, text };
};

export const actions = {
    goBack: async () => {
        const state = getState();
        if (state.setModal) {
            actions.closeSetModal();
            return;
        }
        if (state.modal === 'confirm') {
            const { ui } = await import('./ui.js');
            ui.resolveConfirm(false);
            return;
        }
        if (state.modal) {
            actions.closeModal();
            return;
        }
        switch (state.view) {
            case 'exercise': await actions.openSession(state.activeSessionId); break;
            case 'session': await actions.openWeek(state.activeWeekId); break;
            case 'week': case 'history': case 'analytics': case 'exercise_history': await actions.goHome(); break;
            case 'planes': await actions.goHome(); break;
            default: await actions.goHome();
        }
    },
    startRestTimer: async (seconds) => {
        restTimer.start(seconds);
        const { ui } = await import('./ui.js');
        ui.bindTimerBar();
        ui.toast(`⏱ Descanso ${restTimer.format(Math.max(10, Math.min(600, seconds || 90)))}`);
    },
    toggleRestTimer: async () => restTimer.toggle(),
    cancelRestTimer: async () => restTimer.stop(),
    submitForm: async (formId, values) => {
        try {
            let result = null;
            if (formId === 'add_exercise') {
                result = await logic.addNewExerciseToSession(values.weekId, values.sessionId, values);
            } else if (formId === 'create_catalog_exercise') {
                result = await logic.createCatalogExercise(values);
            } else if (formId === 'create_catalog_machine') {
                result = await logic.createCatalogMachine(values);
            } else if (formId === 'edit_session') {
                await logic.editSession(values.weekId, values.sessionId, values);
            } else if (formId === 'edit_exercise') {
                // [FIX 2026-12] editExercise puede cambiar exercise_id (al cambiar
                // máquina o ejercicio cambia la clave de variante). Se captura el id
                // devuelto y se usa más abajo para aplicar el plan; si no,
                // applyFlatOverride buscaría el ejercicio con el id viejo, no lo
                // encontraría y el cambio de plan se perdía en silencio.
                const editedId = (await logic.editExercise(values.weekId, values.sessionId, values.exerciseId, values)) || values.exerciseId;
                // [AUD26-1/S-6] Si los campos de plan vienen rellenos (vienen
                // prellenados con el plan vigente), se aplica el override:
                // editar el ejercicio y ajustar el plan son un solo gesto.
                // [REVISIÓN Chew 2026-12] Un campo vacío ('') NO es un plan:
                // antes el guard lo dejaba pasar y applyFlatOverride lanzaba
                // ("Sets debe ser un número válido") DESPUÉS de que
                // editExercise ya se hubiera aplicado — éxito parcial + error
                // confuso. Vacío/inválido ⇒ "sin cambio de plan". Y aunque
                // los tres lleguen rellenos, sólo se aplica si difieren del
                // prellenado (evitar fijar un override idéntico al vigente).
                const planValues = [values.plan_sets, values.plan_reps, values.plan_load];
                const planFilled = planValues.every((v) => v !== null && v !== undefined && utils.parseDecimal(v) !== null);
                if (planFilled) {
                    const ex = await logic.getExercise(values.weekId, values.sessionId, editedId);
                    const planArr = ex ? logic.getResolvedPlan(ex) : [];
                    const lastPlan = planArr.length > 0 ? planArr[planArr.length - 1] : { reps: '', load: '' };
                    const prefill = [String(planArr.length || ''), String(lastPlan.reps ?? ''), String(lastPlan.load ?? '')];
                    const changed = planValues.some((v, i) => String(v).trim() !== prefill[i].trim());
                    if (changed) {
                        await logic.applyFlatOverride(values.weekId, values.sessionId, editedId, values.plan_sets, values.plan_reps, values.plan_load);
                    }
                }
            } else if (formId === 'delete_exercise') {
                await logic.deleteExercise(values.weekId, values.sessionId, values.exerciseId);
            } else if (formId === 'ai_routine') {
                await actions.generateRoutineFromAI(values);
                return;
            }
            if (result?.reopened) return;
            const { ui } = await import('./ui.js');
            ui.toast('✓ Guardado');
        } catch (error) {
            const { ui } = await import('./ui.js');
            // [D.2] Si la generación con IA lanza, el modal no puede quedarse
            // en "Generando…": se descarga el spinner y se muestra el error.
            try {
                const current = getState();
                if (current.aiOutput && current.aiOutput.loading) {
                    setState({
                        ...current,
                        aiOutput: { ...current.aiOutput, loading: false, text: '', error: error.message }
                    });
                    ui.render();
                }
            } catch (_e) { /* noop */ }
            ui.toast(`⚠️ ${error.message}`);
        }
    },
    editSession: async () => {
        const state = getState();
        const session = await logic.getSession(state.activeWeekId, state.activeSessionId);
        if (!session) return;
        const { ui } = await import('./ui.js');
        await ui.openForm({
            formId: 'edit_session',
            title: 'Editar sesión',
            submitLabel: 'Guardar',
            fields: [
                { name: 'weekId', type: 'text', value: state.activeWeekId, hidden: true },
                { name: 'sessionId', type: 'text', value: state.activeSessionId, hidden: true },
                { name: 'title', label: 'Título', type: 'text', required: true, maxLength: 100, value: session.title || '' },
                { name: 'goal_summary', label: 'Objetivo', type: 'text', maxLength: 500, value: session.goal_summary || '' },
                { name: 'scheduled_date', label: 'Fecha programada', type: 'date', value: session.scheduled_date || '' },
                { name: 'estimated_duration_min', label: 'Duración (min)', type: 'number', min: 1, max: 600, required: true, value: String(session.estimated_duration_min || 45) }
            ]
        });
    },
    editExercise: async () => {
        const state = getState();
        const ex = await logic.getExercise(state.activeWeekId, state.activeSessionId, state.activeExerciseId);
        if (!ex) return;
        const { getDb } = await import('./data.js');
        const db = getDb();
        const currentCanonical = ex.canonical_exercise_id || normalizeExerciseId(ex.exercise_id);
        const exerciseEntries = listExerciseCatalog(db.catalogs);
        if (!exerciseEntries.some((entry) => entry.id === currentCanonical)) {
            exerciseEntries.unshift({ id: currentCanonical, name: ex.name || currentCanonical, group: '', custom: false });
        }
        const exerciseOptions = [
            { value: '', label: '— Elegir ejercicio —' },
            ...exerciseEntries.map((entry) => ({
                value: entry.id,
                label: entry.group ? `${entry.name} · ${entry.group}` : entry.name
            }))
        ];

        const currentMachine = resolveMachine(ex, db.catalogs);
        const machineEntries = listMachineCatalog(db.catalogs);
        const nameCounts = new Map();
        machineEntries.forEach((entry) => {
            const key = String(entry.name || '').toLowerCase();
            nameCounts.set(key, (nameCounts.get(key) || 0) + 1);
        });
        const machineOptions = [
            { value: '', label: '— Elegir máquina —' },
            { value: 'general', label: 'Sin máquina' },
            ...machineEntries.map((entry) => {
                const key = String(entry.name || '').toLowerCase();
                const label = nameCounts.get(key) > 1
                    ? `${entry.name} (${entry.equipment_csv || entry.name})`
                    : entry.name;
                return { value: entry.id, label: entry.id === 'machine' ? `${label} (genérica)` : label };
            })
        ];
        const currentMachineSelectable = currentMachine.key !== 'general'
            && currentMachine.key !== 'sin_asignar'
            && machineOptions.some((option) => option.value === currentMachine.key);
        if (currentMachine.key !== 'general' && currentMachine.key !== 'sin_asignar' && !currentMachineSelectable) {
            machineOptions.push({ value: currentMachine.key, label: `${currentMachine.name || currentMachine.key} (actual)` });
        }
        const selectedMachine = currentMachine.key === 'sin_asignar'
            ? ''
            : currentMachine.key;

        const { ui } = await import('./ui.js');
        // [AUD26-1/S-6] "Ajustar Plan" vive DENTRO del modal de edición: los
        // tres inputs que antes vivían en un <details> suelto en la pantalla
        // de ejercicio ahora son campos del formulario, prellenados con el
        // plan vigente. La pantalla de ejercicio queda para lo esencial:
        // tabla de series + ✔.
        const planArr = logic.getResolvedPlan(ex);
        const lastPlan = planArr.length > 0 ? planArr[planArr.length - 1] : { reps: '', load: '' };
        await ui.openForm({
            formId: 'edit_exercise',
            title: 'Editar ejercicio · cambiar la máquina cambia la variante estadística; las series no se reescriben',
            submitLabel: 'Guardar',
            fields: [
                { name: 'weekId', type: 'text', value: state.activeWeekId, hidden: true },
                { name: 'sessionId', type: 'text', value: state.activeSessionId, hidden: true },
                { name: 'exerciseId', type: 'text', value: state.activeExerciseId, hidden: true },
                { name: 'canonical_exercise_id', label: 'Ejercicio', type: 'select', required: true, value: currentCanonical, options: exerciseOptions },
                { name: 'machine_key', label: 'Máquina', type: 'select', required: true, value: selectedMachine, options: machineOptions },
                { name: 'plan_sets', label: 'Plan · series', type: 'number', min: 1, max: 50, value: String(planArr.length || '') },
                { name: 'plan_reps', label: 'Plan · reps por serie', type: 'number', min: 1, max: 200, value: String(lastPlan.reps ?? '') },
                { name: 'plan_load', label: 'Plan · kg por serie', type: 'number', min: 0, max: 2000, value: String(lastPlan.load ?? '') },
                { name: 'recommendations', label: 'Recomendaciones', type: 'textarea', maxLength: 500, value: ex.recommendations || '' }
            ]
        });
    },
    deleteExercise: async () => {
        const state = getState();
        const { ui } = await import('./ui.js');
        const ex = await logic.getExercise(state.activeWeekId, state.activeSessionId, state.activeExerciseId);
        if (!ex) return;
        const ok = await ui.confirm({
            title: 'Eliminar ejercicio',
            message: `¿Eliminar "${ex.name}" de esta sesión?\nSus series registradas también se borrarán.`,
            confirmText: 'Eliminar',
            danger: true
        });
        if (!ok) return;
        await logic.deleteExercise(state.activeWeekId, state.activeSessionId, state.activeExerciseId);
        await actions.openSession(state.activeSessionId);
        ui.toast('✓ Ejercicio eliminado');
    },
    useLastValidSet: async () => {
        const state = getState();
        const wId = state.activeWeekId;
        const sId = state.activeSessionId;
        const exId = state.activeExerciseId;
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return;
        const { analytics: an } = await import('./analytics.js');
        const key = an.exerciseKey(ex);
        const history = an.getExerciseHistory(key).filter(item => item.reps > 0 && item.load > 0);
        const last = history[0];
        if (!last) {
            const { ui } = await import('./ui.js');
            ui.toast('⚠️ Sin sets válidos en el historial');
            return;
        }
        const targetIdx = ex.execution.sets.findIndex(s => s.reps === null || s.reps === '' || s.reps === undefined);
        const idx = targetIdx === -1 ? ex.execution.sets.length : targetIdx;
        await logic.updateSet(wId, sId, exId, idx, { reps: last.reps, load: last.load });
        const { ui } = await import('./ui.js');
        // [C.2] Si la serie no existía en el DOM, updateSet la crea pero
        // patchSetRow no encuentra ningún nodo: se guardaba sin verse nada.
        if (document.getElementById(`reps_${idx}`)) {
            ui.patchSetRow(idx, { reps: last.reps, load: last.load, isDone: true });
        } else {
            await ui.render();
        }
        ui.toast(`✓ Set ${idx + 1}: ${last.reps} × ${last.load} kg`);
    },
    deleteSet: async (wId, sId, exId, setIdx) => {
        const removed = await logic.deleteSet(wId, sId, exId, setIdx);
        const { ui } = await import('./ui.js');
        if (!removed) {
            ui.toast('⚠️ No se pudo eliminar la serie');
            return;
        }
        lastDeletedSet = { wId, sId, exId, setIdx, set: removed };
        ui.toastAction('🗑 Serie eliminada', 'Deshacer', () => actions.undoDeleteSet());
        await ui.render();
    },
    undoDeleteSet: async () => {
        const snapshot = lastDeletedSet;
        if (!snapshot) return;
        lastDeletedSet = null;
        const ok = await logic.insertSet(snapshot.wId, snapshot.sId, snapshot.exId, snapshot.setIdx, snapshot.set);
        const { ui } = await import('./ui.js');
        if (!ok) {
            ui.toast('⚠️ No se pudo restaurar la serie');
            return;
        }
        ui.toast('✓ Serie restaurada');
        await ui.render();
    },
    reopenSession: async () => {
        const state = getState();
        const session = await logic.getSession(state.activeWeekId, state.activeSessionId);
        if (!session || session.session_completion.status !== 'completed') return;
        const { ui } = await import('./ui.js');
        const ok = await ui.confirm({
            title: 'Reabrir sesión',
            message: 'La sesión volverá a estar en curso para corregir series o notas. ¿Continuar?',
            confirmText: 'Reabrir'
        });
        if (!ok) return;
        const reopened = await logic.reopenSession(state.activeWeekId, state.activeSessionId);
        if (!reopened) return;
        ui.toast('✓ Sesión reabierta');
        await ui.render();
    },
    restoreBackup: async (timestamp) => {
        const { ui } = await import('./ui.js');
        const ok = await ui.confirm({
            title: 'Restaurar backup',
            message: `¿Restaurar el backup del ${utils.formatDate(timestamp)}?\nSe reemplazarán los datos actuales.`,
            confirmText: 'Restaurar',
            danger: true
        });
        if (!ok) return;
        await backup.restore(timestamp, actions, ui.toast);
    },
    openSessionImportPreview: async (clean) => {
        const { getDb } = await import('./data.js');
        const db = getDb();
        const state = getState();
        const sourceId = clean.source_week?.week_id || null;
        const defaultTarget = state.activeWeekId && state.activeWeekId !== sourceId && db.weeks?.[state.activeWeekId]
            ? state.activeWeekId
            : '__new__';
        const exercises = clean.session.exercises?.length || 0;
        const sets = (clean.session.exercises || []).reduce((total, ex) => (
            total + (ex.execution?.sets?.length || ex.baseline?.set_plan?.length || Number(ex.baseline?.planned_sets) || 0)
        ), 0);
        setState({
            ...state,
            modal: 'import_session_preview',
            importPreview: null,
            importSessionPreview: {
                session: clean.session,
                sourceWeek: clean.source_week,
                exportedAt: clean.exported_at,
                targetWeekId: defaultTarget,
                scheduledDate: clean.session.scheduled_date || '',
                mode: 'copy',
                exercises,
                sets,
                warnings: []
            }
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    updateImportSessionField: async (field, value) => {
        const state = getState();
        const preview = state.importSessionPreview;
        if (!preview) return;
        const next = { ...preview, [field]: value };
        if (field === 'targetWeekId') next.mode = 'copy';
        setState({ ...state, importSessionPreview: next });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    updateImportScheduleField: async (field, value) => {
        const state = getState();
        const preview = state.importPreview;
        if (!preview || !pendingImportWeek) return;
        const current = preview.schedule || buildScheduleState(pendingImportWeek.sessions);
        const next = buildScheduleState(pendingImportWeek.sessions, { ...current, [field]: value });
        setState({ ...state, importPreview: { ...preview, schedule: next } });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    confirmImportSession: async () => {
        if (!pendingImportSession) return;
        const preview = getState().importSessionPreview;
        if (!preview) return;
        const clean = pendingImportSession;
        setState({ ...getState(), modal: null, importSessionPreview: null });
        try {
            const result = await logic.importSessionIntoWeek(clean.session, preview.targetWeekId, {
                mode: preview.mode,
                scheduledDate: preview.scheduledDate || null,
                replaceSessionId: preview.session.session_id
            });
            pendingImportSession = null;
            await actions.openWeek(result.weekId);
            const { ui } = await import('./ui.js');
            ui.toast(preview.mode === 'replace' ? '✓ Día reemplazado' : '✓ Día importado');
        } catch (e) {
            pendingImportSession = clean;
            setState({
                ...getState(),
                modal: 'import_session_preview',
                importSessionPreview: preview
            });
            const { ui } = await import('./ui.js');
            ui.toast(`⚠️ No se pudo importar el día: ${e.message}`);
            await ui.render();
        }
    },
    confirmImportPreview: async () => {
        if (!pendingImportWeek) return;
        const preview = getState().importPreview;
        const week = preview?.schedule?.enabled
            ? {
                ...pendingImportWeek,
                sessions: scheduling.scheduleSessions(pendingImportWeek.sessions, {
                    startDate: preview.schedule.startDate,
                    cadenceDays: preview.schedule.cadenceDays
                })
            }
            : pendingImportWeek;
        setState({ ...getState(), modal: null, importPreview: null });
        try {
            await logic.createWeekFromImport(week, actions);
            pendingImportWeek = null;
        } catch (e) {
            // [B.3] El payload sólo se consume cuando la importación termina:
            // si algo falla, la previsualización vuelve para reintentar o cancelar.
            console.error('Error importando la semana:', e);
            pendingImportWeek = week;
            const after = getState();
            if (!after.modal) setState({ ...after, modal: 'import_preview', importPreview: preview });
            const { ui } = await import('./ui.js');
            ui.toast(`⚠️ No se pudo importar: ${e.message}`);
            await ui.render();
        }
    },
    aiDownload: async () => {
        const { ai } = await import('./ai.js');
        const { ui } = await import('./ui.js');
        ui.toast('⬇ Descargando modelo de IA…');
        const ok = await ai.download();
        if (ok) {
            await ai.init();
            ui.render();
            ui.toast('✓ IA local lista');
        } else {
            ui.toast('⚠️ No se pudo descargar la IA');
        }
    },
    aiSuggestLoad: async () => {
        const state = getState();
        const { ai } = await import('./ai.js');
        const { ui } = await import('./ui.js');
        if (!state.setModal) return;
        const { wId, sId, exId, setIndex } = state.setModal;
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) return;
        const history = analytics.getExerciseHistory(analytics.exerciseKey(ex))
            .slice(0, 6)
            .map((item) => ({ reps: item.reps, load: item.load, rir: item.rir }));
        const planArr = logic.getResolvedPlan(ex);
        const plan = planArr[setIndex] || planArr[planArr.length - 1] || { reps: 8 };
        const targetRir = 2;
        const result = await ai.suggestLoad({
            exerciseName: ex.name,
            history,
            targetReps: plan.reps || 8,
            targetRir
        });
        const input = document.getElementById('modal_load');
        if (!result.ok) {
            if (input) input.focus();
            ui.toast(`⚠️ ${result.error}`);
            return;
        }
        if (input) {
            input.value = String(result.value);
            input.focus();
        }
        ui.toast(`✨ Sugerido: ${result.value} kg`);
    },
    aiRecommend: async () => {
        const state = getState();
        const { ai } = await import('./ai.js');
        const { ui } = await import('./ui.js');
        const ex = await logic.getExercise(state.activeWeekId, state.activeSessionId, state.activeExerciseId);
        if (!ex) return;
        setState({ ...state, modal: 'ai_output', aiOutput: { title: '✨ Recomendación', loading: true, text: '', applyAction: 'aiApplyRecommend' } });
        ui.render();
        // [D.2] Si algo lanza (analytics malformado, etc.) el modal no puede
        // quedarse en "Generando…" para siempre.
        try {
            const key = analytics.exerciseKey(ex);
            const history = analytics.getExerciseHistory(key).slice(0, 6);
            const recent = history.map((item) => `${item.reps}rep x ${item.load}kg RIR ${item.rir ?? '-'}`).join(' | ');
            const result = await ai.recommend({
                exerciseId: key,
                name: ex.name,
                goal: state.seasonObjective || 'fuerza',
                metrics: recent || 'sin datos'
            });
            const current = getState();
            if (!result.ok) {
                setState({ ...current, aiOutput: { title: '✨ Recomendación', loading: false, text: '', error: result.error } });
            } else {
                setState({ ...current, aiOutput: { title: '✨ Recomendación', loading: false, text: result.value, applyAction: 'aiApplyRecommend' } });
            }
        } catch (error) {
            console.error('Recomendación IA falló:', error);
            setState({
                ...getState(),
                aiOutput: { title: '✨ Recomendación', loading: false, text: '', error: error.message }
            });
        }
        ui.render();
    },
    aiApplyRecommend: async () => {
        const state = getState();
        const text = state.aiOutput?.text || '';
        if (!text) return;
        // [NOTAS-UNICAS] Recomendaciones y notas son un único cuadro: la sugerencia
        // de IA se AÑADE a las notas existentes (no las pisa) y se guarda en `notes`.
        const ex = await logic.getExercise(state.activeWeekId, state.activeSessionId, state.activeExerciseId);
        const merged = (ex && ex.notes) ? `${ex.notes}\n\n${text}` : text;
        await logic.updateExerciseNote(state.activeWeekId, state.activeSessionId, state.activeExerciseId, merged);
        setState({ ...state, modal: null, aiOutput: null });
        const { ui } = await import('./ui.js');
        ui.render();
        ui.toast('✓ Recomendación guardada');
    },
    aiInsight: async () => {
        const state = getState();
        const { ai } = await import('./ai.js');
        const { ui } = await import('./ui.js');
        const db = (await import('./data.js')).getDb();
        const bounds = analytics.periodBounds('last_30_days', db.seasons);
        const metrics = analytics.summarize(db, null, bounds);
        const payload = {
            tonelaje_kg: metrics.tonnage,
            series_registradas: metrics.registered_sets,
            series_duras: metrics.hard_sets,
            sesiones_completadas: metrics.completed_sessions,
            sesiones_previstas: metrics.planned_sessions,
            adhesion_pct: metrics.adherence,
            e1rm_referencia: metrics.reference_e1rm,
            variacion_pct: metrics.change_percent
        };
        setState({ ...state, modal: 'ai_output', aiOutput: { title: '✨ Insight (últimos 30 días)', loading: true, text: '' } });
        ui.render();
        try {
            const result = await ai.insight(payload);
            const current = getState();
            if (!result.ok) {
                setState({ ...current, aiOutput: { title: '✨ Insight (últimos 30 días)', loading: false, text: '', error: result.error } });
            } else {
                setState({ ...current, aiOutput: { title: '✨ Insight (últimos 30 días)', loading: false, text: result.value } });
            }
        } catch (error) {
            console.error('Insight IA falló:', error);
            setState({
                ...getState(),
                aiOutput: { title: '✨ Insight (últimos 30 días)', loading: false, text: '', error: error.message }
            });
        }
        ui.render();
    },
    aiGenerateRoutine: async () => {
        const { ui } = await import('./ui.js');
        await ui.openForm({
            formId: 'ai_routine',
            title: 'Generar rutina con IA local',
            submitLabel: 'Generar',
            fields: [
                { name: 'goal', label: 'Objetivo (ej: fuerza, hipertrofia)', type: 'text', required: true, maxLength: 60, value: 'fuerza' },
                { name: 'sessionCount', label: 'Sesiones (1-6)', type: 'number', required: true, min: 1, max: 6, value: '3' }
            ]
        });
    },
    /**
     * F5 — Genera la rutina sesión a sesión (límite 256 tokens/llamada),
     * arma la semana completa y la pasa por `validate.json` antes del preview.
     * Cualquier fallo cae al flujo manual sin bloquear nada.
     */
    generateRoutineFromAI: async (values) => {
        const { ai } = await import('./ai.js');
        const { validate: validator } = await import('./validate.js');
        const { ui } = await import('./ui.js');
        const { getDb } = await import('./data.js');
        const goal = String(values.goal || 'fuerza');
        const sessionCount = Math.max(1, Math.min(6, parseInt(values.sessionCount, 10) || 3));

        setState({ ...getState(), modal: 'ai_output', aiOutput: { title: '✨ Generando rutina', loading: true, text: '' } });
        ui.render();

        const sessions = [];
        const used = [];
        let failures = 0;
        for (let i = 1; i <= sessionCount; i++) {
            const result = await ai.generateSession({ goal, sessionIndex: i, avoid: [...used] });
            if (!result.ok || !result.value) {
                failures += 1;
                continue;
            }
            const generated = result.value;
            const sessionId = `ia_dia_${i}_${utils.uuid().slice(-6)}`;
            const exercises = (generated.exercises || []).slice(0, 6).map((item, idx) => {
                const id = String(item.exercise_id || '').trim();
                if (id) used.push(id);
                const plannedSets = Math.max(1, Math.min(10, parseInt(item.planned_sets, 10) || 3));
                const plannedReps = Math.max(1, Math.min(30, parseInt(item.planned_reps, 10) || 8));
                const plannedLoad = Math.max(0, Math.min(1000, parseFloat(item.planned_load) || 0));
                return {
                    exercise_id: id || `ia_ej_${idx}`,
                    name: String(item.name || '').slice(0, 100) || `Ejercicio ${idx + 1}`,
                    machine_name: 'IA local',
                    equipment_csv_name: '',
                    recommendations: '',
                    baseline: { planned_sets: plannedSets, planned_reps: plannedReps, planned_load: plannedLoad },
                    override: null,
                    execution: { sets: [] },
                    completion: { status: 'pending', completed_at: null },
                    notes: '',
                    modified_at: utils.isoNow()
                };
            });
            sessions.push({
                session_id: sessionId,
                title: String(generated.title || `Día ${i}`).slice(0, 100),
                goal_summary: goal,
                estimated_duration_min: 45,
                session_completion: { status: 'pending', started_at: null, completed_at: null },
                scheduled_date: null,
                session_notes: '',
                exercises,
                modified_at: utils.isoNow()
            });
        }

        const current = getState();
        if (sessions.length === 0) {
            setState({
                ...current,
                aiOutput: {
                    title: '✨ Generando rutina',
                    loading: false,
                    text: '',
                    error: failures > 0 ? 'La IA local no pudo generar una rutina válida' : 'Sin salida de la IA'
                }
            });
            ui.render();
            return;
        }

        const db = getDb();
        const weekNum = logic.nextWeekNumber(db);
        const weekPayload = {
            week: {
                week_id: utils.uuid(),
                week_number: weekNum,
                source: 'IA local',
                notes: `Generada con Gemini Nano · objetivo: ${goal}`,
                modified_at: utils.isoNow()
            },
            sessions,
            generated_at: utils.isoNow(),
            schema_version: 1
        };

        let cleanWeek;
        try {
            cleanWeek = validator.json(JSON.stringify(weekPayload));
        } catch (error) {
            setState({
                ...current,
                aiOutput: { title: '✨ Generando rutina', loading: false, text: '', error: `JSON rechazado: ${error.message}` }
            });
            ui.render();
            return;
        }

        pendingImportWeek = cleanWeek;
        const warnings = [];
        if (failures > 0) warnings.push(`${failures} sesión(es) no generadas por la IA; se importan solo las válidas.`);
        const exercises = cleanWeek.sessions.reduce((n, ses) => n + (ses.exercises?.length || 0), 0);
        const sets = cleanWeek.sessions.reduce((n, ses) => n + (ses.exercises || []).reduce((m, ex) => m + (ex.execution?.sets?.length || 0), 0), 0);
        setState({
            ...current,
            modal: 'import_preview',
            aiOutput: null,
            importPreview: {
                weekNumber: cleanWeek.week.week_number,
                source: 'IA local',
                sessions: cleanWeek.sessions.length,
                exercises,
                sets,
                sessionTitles: cleanWeek.sessions.map(s => s.title),
                schedule: buildScheduleState(cleanWeek.sessions),
                warnings
            }
        });
        ui.render();
    },
    goHome: async () => {
        const state = getState();
        setState({
            ...state,
            view: 'home',
            activeWeekId: null,
            activeSessionId: null,
            activeExerciseId: null
        });
        // [AUD26-1/U-8] Navegar a Home NO cancela el descanso ni suelta el
        // Wake Lock: el timer es duradero (persistido y con barra global
        // fija) y la referencia de sesión la libera finishSession. Antes
        // restTimer.stop() + wakeLock.release() mataban el descanso en
        // cuanto el usuario volvía atrás.
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openWeek: async (id) => {
        const state = getState();
        setState({
            ...state,
            activeWeekId: id,
            view: 'week'
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openSession: async (id) => {
        const state = getState();
        setState({
            ...state,
            activeSessionId: id,
            view: 'session'
        });
        await logic.startSession(state.activeWeekId, id);
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openExercise: async (id) => {
        const state = getState();
        setState({
            ...state,
            activeExerciseId: id,
            view: 'exercise'
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openPlanes: async () => {
        const state = getState();
        setState({ ...state, activeWeekId: null, view: 'planes', planesPage: 0, planesQuery: '' });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openCalendar: async () => {
        const state = getState();
        const now = new Date();
        setState({
            ...state,
            view: 'calendar',
            calendarMonth: state.calendarMonth || { year: now.getFullYear(), month: now.getMonth() },
            calendarSelectedDay: null
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    shiftCalendarMonth: async (delta) => {
        const state = getState();
        const now = new Date();
        const current = state.calendarMonth || { year: now.getFullYear(), month: now.getMonth() };
        const shifted = new Date(Number(current.year), Number(current.month) + Number(delta || 0), 1, 12);
        setState({
            ...state,
            calendarMonth: { year: shifted.getFullYear(), month: shifted.getMonth() },
            calendarSelectedDay: null
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    calendarToday: async () => {
        const state = getState();
        const now = new Date();
        setState({
            ...state,
            calendarMonth: { year: now.getFullYear(), month: now.getMonth() },
            calendarSelectedDay: null
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    selectCalendarDay: async (date) => {
        const state = getState();
        setState({ ...state, calendarSelectedDay: date || null });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openCalendarSession: async (weekId, sessionId) => {
        if (!weekId || !sessionId) return;
        setState({ ...getState(), activeWeekId: weekId, activeSessionId: sessionId });
        await actions.openSession(sessionId);
    },
    openAnalytics: async () => {
        const state = getState();
        setState({ ...state, view: 'analytics', analyticsObsPage: 0 });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    selectAnalyticsPeriod: async (period) => {
        const state = getState();
        setState({ ...state, analyticsPeriod: period, analyticsObsPage: 0 });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    selectAnalyticsVariant: async (exerciseKey) => {
        const state = getState();
        setState({ ...state, analyticsExerciseKey: exerciseKey || null, analyticsObsPage: 0 });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    loadMorePlanes: async () => {
        const state = getState();
        setState({ ...state, planesPage: (state.planesPage || 0) + 1 });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    loadMoreHistory: async () => {
        const state = getState();
        setState({ ...state, historyPage: (state.historyPage || 0) + 1 });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    loadMoreObservations: async () => {
        const state = getState();
        setState({ ...state, analyticsObsPage: (state.analyticsObsPage || 0) + 1 });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    loadMoreRecords: async () => {
        const state = getState();
        setState({ ...state, recordsPage: (state.recordsPage || 0) + 1 });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    updateScheduledDate: async (date, weekId, sessionId) => {
        const state = getState();
        const wId = weekId || state.activeWeekId;
        const sId = sessionId || state.activeSessionId;
        try {
            await logic.updateScheduledDate(wId, sId, date);
            const { ui } = await import('./ui.js');
            ui.toast('✓ Fecha programada actualizada');
        } catch (error) {
            const { ui } = await import('./ui.js');
            ui.toast(`⚠️ ${error.message}`);
        }
    },
    createSeason: async () => {
        const state = getState();
        setState({ ...state, modal: 'season_form', seasonForm: null });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    submitSeasonForm: async () => {
        const name = document.getElementById('season_name')?.value;
        const start_date = document.getElementById('season_start')?.value;
        const objective = document.getElementById('season_objective')?.value;
        const notes = document.getElementById('season_notes')?.value;
        const priority_exercise_keys = [...document.querySelectorAll('[name="season_priority"]:checked')].map(input => input.value);
        try {
            const prepared = await logic.prepareSeasonCreate({ name, start_date, objective, notes, priority_exercise_keys });
            if (prepared.requiresConfirmation) {
                const state = getState();
                setState({ ...state, seasonPrepared: prepared, modal: 'season_confirm' });
                const { ui } = await import('./ui.js');
                ui.render();
                return;
            }
            await logic.applySeasonCreate(prepared);
            const state = getState();
            setState({ ...state, analyticsPeriod: 'active_season', modal: null, seasonPrepared: null });
            const { ui } = await import('./ui.js');
            ui.toast('✓ Temporada creada y activada');
            ui.render();
        } catch (error) {
            const { ui } = await import('./ui.js');
            ui.toast(`⚠️ ${error.message}`);
        }
    },
    confirmSeasonCreate: async () => {
        const state = getState();
        if (!state.seasonPrepared) return;
        await logic.applySeasonCreate(state.seasonPrepared);
        setState({ ...state, analyticsPeriod: 'active_season', modal: null, seasonPrepared: null });
        const { ui } = await import('./ui.js');
        ui.toast('✓ Temporada creada y activada');
        ui.render();
    },
    closeActiveSeason: async () => {
        const { getDb } = await import('./data.js');
        const { seasons } = await import('./seasons.js');
        const active = seasons.active(getDb());
        if (!active) return;
        const { ui } = await import('./ui.js');
        const ok = await ui.confirm({
            title: 'Cerrar temporada',
            message: `¿Cerrar "${active.name}"? Podrás seguir viendo su informe.`,
            confirmText: 'Cerrar temporada'
        });
        if (!ok) return;
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        await logic.closeSeason(active.season_id, today);
        const state = getState();
        setState({ ...state, analyticsPeriod: `season:${active.season_id}`, analyticsSeasonId: active.season_id });
        ui.toast('✓ Temporada cerrada');
        ui.render();
    },
    manageSeasons: async () => {
        const state = getState();
        setState({ ...state, modal: 'season_manage' });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openHelp: async () => {
        const state = getState();
        setState({ ...state, modal: 'help' });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    copyLLMPrompt: async () => {
        const { LLM_PROMPT_TEMPLATE } = await import('./config.js');
        const { ui } = await import('./ui.js');
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(LLM_PROMPT_TEMPLATE);
                ui.toast('✓ Prompt copiado al portapapeles');
            } else {
                const ta = document.createElement('textarea');
                ta.value = LLM_PROMPT_TEMPLATE;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
                ui.toast('✓ Prompt copiado al portapapeles');
            }
        } catch (_e) {
            ui.toast('⚠️ No se pudo acceder al portapapeles');
        }
    },
    openHistory: async () => {
        const state = getState();
        setState({ ...state, view: 'history', historyPage: 0, historyQuery: '' });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openExerciseHistory: async (exerciseKey) => {
        const state = getState();
        setState({
            ...state,
            historyExercise: exerciseKey,
            view: 'exercise_history',
            recordsPage: 0
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openImport: async () => {
        const state = getState();
        setState({ ...state, modal: 'import' });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    openBackups: async () => {
        const state = getState();
        setState({ ...state, modal: 'backups' });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    closeModal: async () => {
        const state = getState();
        // [B.4] Al cerrar se descarta también la cola de conflictos y el merge
        // pendiente: antes quedaban colgando y sin forma de cancelarlos.
        pendingImportWeek = null;
        pendingImportSession = null;
        setState({
            ...state,
            modal: null,
            dialog: null,
            form: null,
            importPreview: null,
            importSessionPreview: null,
            conflictQueue: [],
            currentConflictIndex: 0,
            pendingMergeData: null,
            pendingMergeSeasons: null,
            pendingMergeCatalogs: null,
            seasonPrepared: state.modal === 'season_confirm' ? state.seasonPrepared : null
        });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    discardImport: async () => {
        const { ui } = await import('./ui.js');
        await actions.closeModal();
        ui.toast('⚠️ Importación descartada');
    },
    openSetModal: async (wId, sId, exId, setIndex) => {
        const repsInput = document.getElementById(`reps_${setIndex}`);
        const loadInput = document.getElementById(`load_${setIndex}`);
        const currentReps = repsInput ? repsInput.value : undefined;
        const currentLoad = loadInput ? loadInput.value : undefined;

        const exercise = await logic.getExercise(wId, sId, exId);
        const set = exercise?.execution?.sets?.[setIndex];
        const selectedRIR = set?.rir === null || set?.rir === undefined ? null : set.rir;
        const selectedRIRIsOpenEnded = Boolean(set?.rir_is_open_ended);
        const state = getState();
        setState({
            ...state,
            setModal: { wId, sId, exId, setIndex, currentReps, currentLoad },
            selectedRIR,
            selectedRIRIsOpenEnded
        });
        const { ui } = await import('./ui.js');
        ui.render();
        // [AUD26-1/U-4] Al abrir, el foco entra en el diálogo (tabindex="-1" +
        // focus con preventScroll: sin teclado emergente — U-7 — y sin quedarse
        // el foco en el ✔ de fondo).
        try {
            document.querySelector('.modal-overlay .modal-content')?.focus({ preventScroll: true });
        } catch (_e) { /* noop */ }
    },
    closeSetModal: async () => {
        const state = getState();
        setState({ ...state, setModal: null, selectedRIR: null, selectedRIRIsOpenEnded: false });
        const { ui } = await import('./ui.js');
        ui.closeSetModalOverlay();
        ui.syncRenderKey();
    },
    // [AUD26-1/U-3] ¿Hay cambios sin guardar en el modal de serie? Compara
    // los inputs actuales contra la serie persistida (reps/carga/nota/RIR).
    isSetModalDirty: async () => {
        const state = getState();
        if (!state.setModal) return false;
        const { wId, sId, exId, setIndex } = state.setModal;
        const { logic } = await import('./logic.js');
        const exercise = await logic.getExercise(wId, sId, exId);
        const set = exercise?.execution?.sets?.[setIndex];
        if (!set) return false;
        const num = (v) => {
            const n = parseFloat(String(v ?? '').replace(',', '.'));
            return isNaN(n) ? null : n;
        };
        const repsEl = document.getElementById('modal_reps');
        const loadEl = document.getElementById('modal_load');
        const notesEl = document.getElementById('modal_notes');
        if (repsEl && num(repsEl.value) !== (set.reps ?? null)) return true;
        if (loadEl && num(loadEl.value) !== (set.load ?? null)) return true;
        if (notesEl && (notesEl.value || '') !== (set.notes || '')) return true;
        const savedRir = (set.rir === null || set.rir === undefined) ? null : set.rir;
        const curRir = (state.selectedRIR === null || state.selectedRIR === undefined) ? null : state.selectedRIR;
        if (curRir !== savedRir) return true;
        if (Boolean(state.selectedRIRIsOpenEnded) !== Boolean(set.rir_is_open_ended)) return true;
        return false;
    },
    selectRIR: async (value, isOpenEnded = false, source = null) => {
        // [AUD26-1/S-1] RIR opcional: tocar de nuevo el botón ya seleccionado
        // lo quita (estado null) en lugar de dejar una selección fija.
        const alreadySelected = Boolean(source && source.classList && source.classList.contains('selected'));
        // [AUD26-1/U-4] La selección se parchea en sitio (sin re-render):
        // aria-pressed va en el mismo paso que la clase 'selected'.
        document.querySelectorAll('.rir-btn').forEach(btn => { btn.classList.remove('selected'); btn.setAttribute('aria-pressed', 'false'); });
        const state = getState();
        if (alreadySelected) {
            setState({ ...state, selectedRIR: null, selectedRIRIsOpenEnded: false });
            return;
        }
        if (source) { source.classList.add('selected'); source.setAttribute('aria-pressed', 'true'); }
        setState({ ...state, selectedRIR: value, selectedRIRIsOpenEnded: isOpenEnded });
    },
    // [AUD26-1/S-1] Un único guardado: sustituye a saveSetWithRIR +
    // saveSetWithoutRIR. Sin RIR seleccionado se guarda rir:null (el modelo
    // ya lo soporta); una serie completada sigue bloqueada (F-2 en logic).
    saveSet: async () => {
        const state = getState();
        const { wId, sId, exId, setIndex } = state.setModal;
        const reps = document.getElementById('modal_reps').value;
        const load = document.getElementById('modal_load').value;
        const notes = document.getElementById('modal_notes').value;
        const rir = state.selectedRIR;

        if (!reps || !load) {
            const { ui } = await import('./ui.js');
            ui.toast('⚠️ Completa reps y carga');
            return;
        }

        // [AUD26-1/U-11] Parsing decimal coma/punto (teclado es-ES): un valor
        // inválido se rechaza aquí en vez de truncarse en silencio.
        const repsVal = utils.parseDecimal(reps);
        const loadVal = utils.parseDecimal(load);
        if (repsVal === null || loadVal === null) {
            const { ui } = await import('./ui.js');
            ui.toast('⚠️ Completa reps y carga');
            return;
        }

        // [REVISIÓN UI 2026-12/MEDIA-1] updateSet ahora devuelve booleano:
        // si el guard F-2 rechaza (sesión completada) o el ejercicio no
        // existe, NO se cierra el modal, no se tacha la fila, no hay toast
        // de éxito ni timer — antes la UI celebraba un guardado que nunca
        // llegó a la DB (doble toast contradictorio con el 🔒).
        const ok = await logic.updateSet(wId, sId, exId, setIndex, {
            reps: repsVal,
            load: loadVal,
            rir: (rir === null || rir === undefined) ? null : rir,
            rir_is_open_ended: (rir === null || rir === undefined) ? false : Boolean(state.selectedRIRIsOpenEnded),
            notes: notes
        });
        if (!ok) return;
        setState({ ...state, setModal: null, selectedRIR: null, selectedRIRIsOpenEnded: false });
        const { ui } = await import('./ui.js');
        ui.closeSetModalOverlay();
        ui.patchSetRow(setIndex, { reps: repsVal, load: loadVal, isDone: true });
        ui.syncRenderKey();
        ui.toast('✓ Set guardado');
        utils.haptic(15);
        restTimer.start(90);
        ui.bindTimerBar();
    },
    pasteFromClipboard: async () => pasteIntoTextarea({
        targetId: 'jsonInput',
        emptyMessage: '⚠️ Portapapeles vacío · mantén pulsado el área para pegar',
        successMessage: '✓ Pegado · revisa y pulsa Importar'
    }),
    pasteBackupFromClipboard: async () => pasteIntoTextarea({
        targetId: 'backupJsonInput',
        emptyMessage: '⚠️ Portapapeles vacío · mantén pulsado el área para pegar',
        successMessage: '✓ Pegado · revisa y pulsa Fusionar o Sobrescribir'
    }),
    handleFileSelect: async (input) => loadFileIntoTextarea(input, {
        targetId: 'jsonInput',
        maxBytes: MAX_IMPORT_BYTES,
        label: 'archivo'
    }),
    handleBackupFileSelect: async (input) => loadFileIntoTextarea(input, {
        targetId: 'backupJsonInput',
        maxBytes: MAX_IMPORT_BYTES * 2,
        label: 'archivo de backup'
    }),
    doImport: async () => {
        try {
            const val = document.getElementById('jsonInput').value;
            if(!val || !val.trim()) {
                const { ui } = await import('./ui.js');
                ui.toast("⚠️ Contenido vacío");
                return;
            }
            const detected = importPayload.detectType(importPayload.parse(val));
            if (detected === 'session') {
                const cleanSession = validate.sessionPayload(val);
                // [REVISIÓN UI 2026-12/MEDIA-2] Clamp al rango de edición con
                // aviso visible (precedente U-13: nunca silencioso).
                const adjSession = validate.takeImportAdjustments();
                if (adjSession.length > 0) {
                    const { ui } = await import('./ui.js');
                    ui.toast(`⚠️ ${adjSession.length} valor(es) de series ajustados al rango de edición (reps 1-200 · carga 0-2000 kg)`);
                }
                pendingImportWeek = null;
                pendingImportSession = cleanSession;
                await actions.openSessionImportPreview(cleanSession);
                return;
            }
            if (detected === 'backup') {
                throw new Error('El archivo parece un backup. Usa Backups para restaurarlo.');
            }
            const cleanWeek = validate.json(val);
            // [REVISIÓN UI 2026-12/MEDIA-2] Clamp al rango de edición con
            // aviso visible (precedente U-13: nunca silencioso).
            const adjWeek = validate.takeImportAdjustments();
            if (adjWeek.length > 0) {
                const { ui: uiAdj } = await import('./ui.js');
                uiAdj.toast(`⚠️ ${adjWeek.length} valor(es) de series ajustados al rango de edición (reps 1-200 · carga 0-2000 kg)`);
            }
            pendingImportSession = null;
            pendingImportWeek = cleanWeek;
            const { getDb } = await import('./data.js');
            const db = getDb();
            const exists = Boolean(db.weeks && Object.prototype.hasOwnProperty.call(db.weeks, cleanWeek.week.week_id));
            const sessions = cleanWeek.sessions.length;
            const exercises = cleanWeek.sessions.reduce((n, ses) => n + (ses.exercises?.length || 0), 0);
            // Preferimos las series registradas; si la semana viene solo con
            // planificación, contamos las series del plan para no mostrar 0.
            const sets = cleanWeek.sessions.reduce((n, ses) => n + (ses.exercises || []).reduce((m, ex) => m + (ex.execution?.sets?.length || ex.baseline?.set_plan?.length || Number(ex.baseline?.planned_sets) || 0), 0), 0);
            const warnings = [];
            if (exists) warnings.push('Ya existe una semana con este ID; se fusionará con la actual.');
            if (exercises === 0) warnings.push('La semana no contiene ejercicios.');
            // [T-23] El preview debe enseñar qué se va a importar antes de
            // confirmar, no solo los totales. Detectamos equipo desconocido y
            // cargas a 0 para que el usuario pueda corregir el JSON.
            const equipmentNames = new Set(Object.values(MACHINE_CATALOG).map(machine => String(machine.equipment_csv).toLowerCase()));
            const unknownEquipment = new Set();
            let zeroLoad = 0;
            const sessionDetails = cleanWeek.sessions.map(ses => ({
                title: ses.title || ses.session_id,
                exercises: (ses.exercises || []).map(ex => {
                    const plan = ex.baseline?.set_plan || [];
                    const first = plan[0] || {};
                    const plannedSets = plan.length || Number(ex.baseline?.planned_sets) || ex.execution?.sets?.length || 0;
                    const reps = first.reps ?? ex.baseline?.planned_reps ?? null;
                    const load = first.load ?? ex.baseline?.planned_load ?? null;
                    const equipment = String(ex.equipment_csv_name || ex.machine_name || '').trim();
                    if (equipment && equipment.toLowerCase() !== 'general' && !equipmentNames.has(equipment.toLowerCase())) unknownEquipment.add(equipment);
                    if (Number(load) === 0 && Number(reps) > 0) zeroLoad += 1;
                    return { name: ex.name || 'Ejercicio', equipment: equipment || '—', sets: plannedSets, reps, load };
                })
            }));
            if (unknownEquipment.size > 0) {
                const list = [...unknownEquipment].slice(0, 3).join(', ');
                warnings.push(`Equipo no reconocido en el catálogo: ${list}${unknownEquipment.size > 3 ? '…' : ''}. Revisa la máquina antes de importar.`);
            }
            if (zeroLoad > 0) warnings.push(`${zeroLoad} ejercicio(s) tienen carga 0; revisa si es peso corporal o un dato incompleto.`);
            const state = getState();
            setState({
                ...state,
                modal: 'import_preview',
                importSessionPreview: null,
                importPreview: {
                    weekNumber: cleanWeek.week.week_number,
                    source: cleanWeek.week.source || 'Importado',
                    sessions,
                    exercises,
                    sets,
                    sessionTitles: cleanWeek.sessions.map(s => s.title || s.session_id),
                    sessionDetails,
                    schedule: buildScheduleState(cleanWeek.sessions),
                    warnings
                }
            });
            const { ui } = await import('./ui.js');
            ui.render();
        } catch(e) {
            console.error('Error durante importación:', e);
            pendingImportWeek = null;
            pendingImportSession = null;
            const { ui } = await import('./ui.js');
            ui.toast(`⚠️ ${e.message}`);
        }
    },
restoreFromBackupJSON: async (mode) => {
        const val = document.getElementById('backupJsonInput').value;
        if(!val || !val.trim()) {
            const { ui } = await import('./ui.js');
            ui.toast("⚠️ Contenido vacío");
            return;
        }

        const { ui } = await import('./ui.js');
        const { setDb } = await import('./data.js');

        try {
            ui.toast('⏳ Procesando...');
            await new Promise(r => setTimeout(r, 0));
            const data = await validate.backupJSON(val);
            // [B.5] Las semanas inválidas ya no se descartan en silencio.
            const skippedNote = data.skipped_weeks > 0
                ? `\n\n⚠️ ${data.skipped_weeks} semana(s) del archivo eran inválidas y se descartaron.`
                : '';
            // [REVISIÓN UI 2026-12/MEDIA-2] Clamp al rango de edición con
            // aviso visible (precedente U-13: nunca silencioso).
            const adjBackup = validate.takeImportAdjustments();
            if (adjBackup.length > 0) {
                ui.toast(`⚠️ ${adjBackup.length} valor(es) de series ajustados al rango de edición (reps 1-200 · carga 0-2000 kg)`);
            }
            if (mode === 'replace') {
                const okReplace = await ui.confirm({
                    title: '⚠️ Sobrescribir todo',
                    message: 'Vas a reemplazar TODA la base de datos con este backup.\nSe perderán los datos actuales no guardados.' + skippedNote + '\n\n¿Continuar?',
                    confirmText: 'Sobrescribir',
                    danger: true
                });
                if (!okReplace) return;
                utils.flushSave();
                backup.auto();
                const saved = utils.save(data, null, true);
                if (!saved) {
                    ui.toast('⚠️ No se pudo restaurar: almacenamiento lleno');
                    return;
                }
                const newDb = utils.load();
                setDb(newDb);
                ui.toast(data.skipped_weeks > 0
                    ? `✓ BD reemplazada · ${data.skipped_weeks} semana(s) ignorada(s)`
                    : '✓ Base de datos reemplazada');
                await actions.goHome();
            } else {
                await mergeEngine.startDataMerge(data, actions, (msg) => ui.toast(msg));
                if (data.skipped_weeks > 0) {
                    ui.toast(`⚠️ ${data.skipped_weeks} semana(s) del backup descartadas por ser inválidas`);
                }
            }
        } catch(e) {
            console.error('Error restaurando backup:', e);
            ui.toast(`⚠️ ${e.message}`);
        }
    },
    resolveConflictChoice: async (choice) => {
        const state = getState();
        const conflict = state.conflictQueue[state.currentConflictIndex];
        if (!conflict) return;

        const week = state.pendingMergeData[conflict.weekId];
        if (week) {
            const sessionIdx = week.sessions.findIndex(s => s.session_id === conflict.sessionId);
            if (choice === 'incoming' && sessionIdx !== -1) {
                week.sessions[sessionIdx] = conflict.incoming;
            } else if (choice === 'both') {
                const baseTitle = String(conflict.incoming.title || conflict.incoming.session_id || 'Sesión')
                    .replace(/\s*\(Importada\)$/, '')
                    .slice(0, 89);
                const copySession = {
                    ...conflict.incoming,
                    // [T-19] Un ID con espacios/paréntesis no pasa ID_PATTERN y
                    // se regeneraría en cada reimportación: la copia debe ser estable.
                    session_id: utils.uuid(),
                    title: `${baseTitle} (Importada)`,
                    modified_at: utils.isoNow()
                };
                week.sessions.push(copySession);
            }
        }

        const newIndex = state.currentConflictIndex + 1;
        if (newIndex >= state.conflictQueue.length) {
            await actions.finishConflictResolution();
        } else {
            setState({ ...state, currentConflictIndex: newIndex });
            const { ui } = await import('./ui.js');
            ui.render();
        }
    },
    resolveAllConflicts: async (choice) => {
        const state = getState();
        const total = state.conflictQueue.length;
        for (let i = 0; i < total; i++) {
            const current = getState();
            if (current.currentConflictIndex >= current.conflictQueue.length) break;
            await actions.resolveConflictChoice(choice);
        }
    },
    finishConflictResolution: async () => {
        const state = getState();
        const { setDb, getDb } = await import('./data.js');
        // [B.1] Igual que en startDataMerge: partir de la referencia en memoria
        // tras volcar el debounce, nunca de una copia de localStorage.
        utils.flushSave();
        const currentData = getDb();
        // [P1-3] Aplicar la fusión sobre una copia: si la escritura falla no
        // debe quedar un estado parcial en memoria ni anunciarse como éxito.
        const nextData = {
            ...currentData,
            weeks: state.pendingMergeData,
            seasons: state.pendingMergeSeasons || currentData.seasons,
            catalogs: state.pendingMergeCatalogs || currentData.catalogs
        };
        const saved = utils.save(nextData, backup.auto, true);
        if (!saved) {
            const { ui } = await import('./ui.js');
            ui.toast('⚠️ No se pudo guardar la fusión: almacenamiento lleno');
            return;
        }
        setDb(nextData);
        setState({
            ...state,
            conflictQueue: [],
            currentConflictIndex: 0,
            pendingMergeData: null,
            pendingMergeSeasons: null,
            pendingMergeCatalogs: null,
            modal: null
        });
        const { ui } = await import('./ui.js');
        ui.toast('✓ Fusión completada con tus decisiones');
        await actions.goHome();
    },
    finishSession: async () => {
        const state = getState();
        const s = await logic.getSession(state.activeWeekId, state.activeSessionId);
        if (!s) return;
        const incomplete = s.exercises.filter(e => e.completion.status !== 'completed');
        const { ui } = await import('./ui.js');
        let message = '¿Finalizar sesión?';
        if (incomplete.length > 0) {
            message = `⚠️ Hay ${incomplete.length} ejercicio(s) sin completar.\n\n¿Finalizar sesión de todos modos?`;
        }
        const ok = await ui.confirm({
            title: 'Finalizar sesión',
            message,
            confirmText: 'Finalizar'
        });
        if (!ok) return;
        restTimer.stop();
        await logic.finishSession(state.activeWeekId, state.activeSessionId);
        utils.haptic([30, 40, 30]);
        await actions.viewReport();
    },
    viewReport: async () => {
        const state = getState();
        const data = await logic.generateReport(state.activeWeekId, state.activeSessionId);
        await utils.download(data, `report_${state.activeSessionId}_${new Date().toISOString().split('T')[0]}.json`);
        const { ui } = await import('./ui.js');
        ui.toast("✓ Reporte descargado");
        await actions.goHome();
    },
    // [REVISIÓN UI 2026-12/BAJA] Acción huérfana INTENCIONAL: el botón JSON de
    // la cabecera de semana se retiró en S-4 (ver tests/test_ui_p3.mjs) y el
    // dispatcher conserva esta rama para uso programático/futuro. No es código
    // muerto por olvido: borrarla exige quitar también el case del dispatcher.
    exportWeek: async () => {
        const state = getState();
        const w = await logic.getWeek(state.activeWeekId);
        if (!w) return;
        await utils.download(w, `week_${w.week.week_number}_${new Date().toISOString().split('T')[0]}.json`);
        const { ui } = await import('./ui.js');
        ui.toast("✓ Semana exportada");
    },
    exportSession: async (weekId, sessionId) => {
        const state = getState();
        const wId = weekId || state.activeWeekId;
        const sId = sessionId || state.activeSessionId;
        if (!wId || !sId) return;
        const payload = await logic.buildSessionExport(wId, sId);
        const date = payload.session.scheduled_date || new Date().toISOString().split('T')[0];
        const safeId = String(sId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
        await utils.download(payload, `session_${safeId}_${date}.json`);
        const { ui } = await import('./ui.js');
        ui.toast('✓ Día exportado');
    },
    exportExerciseCSV: async (exerciseKey) => {
        const csv = analytics.exportToCSV(exerciseKey);
        if (!csv) {
            const { ui } = await import('./ui.js');
            ui.toast('⚠️ No hay datos para exportar');
            return;
        }
        const result = await utils.downloadCSV(csv, `${exerciseKey.replace(/\s+/g, '_')}_history.csv`);
        const { ui } = await import('./ui.js');
        ui.toast(result === 'clipboard'
            ? '✓ CSV copiado al portapapeles'
            : result === 'failed' ? '⚠️ No se pudo exportar el CSV' : '✓ CSV exportado');
    },
    exportExerciseJSON: async (exerciseKey) => {
        const data = analytics.exportToJSON(exerciseKey);
        await utils.download(data, `${exerciseKey.replace(/\s+/g, '_')}_history.json`);
        const { ui } = await import('./ui.js');
        ui.toast('✓ JSON exportado');
    },
    exportSeasonJSON: async (seasonId) => {
        const { getDb } = await import('./data.js');
        const { seasons } = await import('./seasons.js');
        const report = seasons.summary(getDb(), seasonId);
        if (report) await utils.download({ export_type: 'season_summary', exported_at: utils.isoNow(), ...report }, `season_${seasonId}.json`);
    },
    deleteSeasonFromManage: async (seasonId) => {
        const { ui } = await import('./ui.js');
        const ok = await ui.confirm({
            title: 'Borrar temporada',
            message: '¿Borrar solo los metadatos de esta temporada?\nLos entrenamientos no se tocan.',
            confirmText: 'Borrar',
            danger: true
        });
        if (!ok) return;
        await logic.deleteSeason(seasonId);
        ui.render();
    },
    exportAllRMs: async () => {
        const state = getState();
        setState({ ...state, modal: 'export_all_rms' });
        const { ui } = await import('./ui.js');
        ui.render();
    },
    downloadAll1RMsJSON: async () => {
        const data = analytics.exportAll1RMs();
        const today = new Date().toISOString().split('T')[0];
        await utils.download(data, `all_1RMs_${today}.json`);
        const { ui } = await import('./ui.js');
        ui.toast(`✓ ${data.total_exercises} ejercicios exportados`);
        await actions.closeModal();
    },
    downloadAll1RMsCSV: async () => {
        const csv = analytics.exportAll1RMsCSV();
        const today = new Date().toISOString().split('T')[0];
        const result = await utils.downloadCSV(csv, `all_1RMs_summary_${today}.csv`);
        const { ui } = await import('./ui.js');
        ui.toast(result === 'clipboard'
            ? '✓ CSV copiado al portapapeles'
            : result === 'failed' ? '⚠️ No se pudo exportar el CSV' : '✓ CSV exportado');
        await actions.closeModal();
    }
};

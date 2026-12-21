import { healthSettings,healthAction } from './health.js';
import { seriesReferences, referenceHtml, bindDifferences } from './seriesComparison.js';
import { syncHtml,syncAction,updateWidget } from './sync.js';
import { activityHtml, bindActivity } from './activity.js';
import { quickHtml, bindQuick } from './fastTraining.js';
import { recoveryHtml, backupDetails, savePortable, undoImport, periodic } from './recovery.js';
import { suggestions } from './equipment.js';
import { gymPanel, bindGym } from './gymMode.js';
import { progressReview } from './weeklyReview.js';
import { catalogPicker, machineDetails } from './catalogPicker.js';
import { openLibrary, renderLibrary } from './libraryView.js';
import { entries } from './library.js';
import { renderWeekResult } from './weekResult.js';
/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE UI
 * [SEC-09] Renderizado & Componentes UI
 * ============================================================================
 */

import { utils } from './utils.js';
import { logic } from './logic.js';
import { analytics } from './analytics.js';
import { perf } from './perf.js';
import { validate } from './validate.js';
import { restTimer } from './restTimer.js';
import { isUnassignedMachine } from './exerciseCatalog.js';
import { bottomNav } from './navigation.js';
import { sessionSummary, summaryHtml } from './sessionSummary.js';
import { goalHtml } from './milestones.js';
import { quickControls, adjustSet } from './setControls.js';
import { dashboardHtml, previousBounds, progressNav, chartHtml } from './progress.js';
import { calendar } from './calendar.js';

// [Opción D · 2026-12] Etiqueta honesta de fiabilidad del e1RM: 'high' =
// series cortas con RIR entero 0-3; el resto son estimaciones (series largas
// o sin RIR) y la UI los rotula como tales en vez de esconderlos.
const confidenceQualityLabel = (confidence) => confidence === 'high'
    ? 'alta confianza'
    : confidence === 'low' ? 'estimado · carga pesada' : 'estimado · series largas';

let uiModule = null;

async function getUiDeps() {
    if (!uiModule) {
        const data = await import('./data.js');
        uiModule = {
            getDb: data.getDb,
            setDb: data.setDb,
            getState: data.getState,
            setState: data.setState
        };
    }
    return uiModule;
}

const PAGE_SIZE = 20;

// [AUD26-1/U-3] Fila de acciones del modal de serie: origen único para el
// render inicial y para la restauración tras "Seguir editando". El Cancelar
// explícito evita la pérdida silenciosa al tocar el margen por accidente.
// [AUD26-1/S-1] Un solo "Guardar": el RIR es opcional (sin selección se
// guarda rir:null); tocar de nuevo un RIR seleccionado lo quita.
// [SET-MODAL-COMPACTO] El Cancelar pasa a ser el ✕ de la fila de título
// (mismo data-action, protección U-3 intacta); abajo queda solo el CTA
// principal para que el modal quepa sin scroll en pantallas de móvil.
const setModalActionsHtml = () => `
    <button type="button" class="primary w-full" data-action="saveSet">
        ✓ Guardar
    </button>`;

// [AUD26-1/S-2] El estado de una sesión se muestra en español (el modelo
// conserva las claves en inglés porque son dato, no etiqueta).
const statusLabel = (status) => ({ pending: 'Pendiente', in_progress: 'En curso', completed: 'Completada' })[status] || status;

/**
 * [E.3] Caché del bundle de analítica. Los cálculos caros (summarize,
 * movingTrend, weeklyLoad, intensityDistribution, comparableRir) sólo dependen
 * de la BD, el periodo y la variante seleccionada: paginar el histórico o
 * repintar la vista no debe volver a calcularlos. Se invalida por identidad de
 * `db` + `db.modified_at` (mismo criterio que `buildIndex`) y por la clave
 * periodo|variante.
 */
let analyticsCache = { db: null, modifiedAt: null, key: null, value: null };

const validateFormField = (field, raw) => {
    if (field.type === 'number') {
        if (raw === null || raw === undefined || String(raw).trim() === '') {
            if (field.required) throw new Error(`${field.label} es obligatorio`);
            return null;
        }
        return validate.number(raw, field.min ?? -Infinity, field.max ?? Infinity, field.label);
    }
    if (field.type === 'date') {
        const clean = validate.date(raw);
        if (field.required && !clean) throw new Error(`${field.label} debe ser una fecha válida`);
        return clean;
    }
    if (field.type === 'select') {
        const value = String(raw ?? '');
        if (field.required && !value) throw new Error(`${field.label} es obligatorio`);
        if (field.options && !field.options.some(opt => String(opt.value) === value)) throw new Error(`${field.label} inválido`);
        return value;
    }
    const clean = validate.string(raw, field.maxLength ?? 500, field.label, field.default ?? '');
    if (field.required && !clean) throw new Error(`${field.label} es obligatorio`);
    return clean;
};

export const ui = {
    _app: null,
    _lastRenderKey: null,
    _lastBaseKey: null,
    _depsCache: null,
    _queryTimer: null,
    get app() {
        if (!this._app) this._app = document.getElementById('app');
        return this._app;
    },
    toast: (msg) => {
        const t = document.getElementById('toast');
        if (!t) return;
        // FIX [H3]: Cada llamada cancela el temporizador anterior para que
        // un segundo toast no quede visible menos de 3 s por culpa del primero.
        if (ui._toastTimer) clearTimeout(ui._toastTimer);
        t.classList.remove('action');
        t.innerText = msg;
        t.classList.add('show');
        ui._toastTimer = setTimeout(() => {
            ui._toastTimer = null;
            t.classList.remove('show');
        }, 3000);
    },
    // [T-30] Toast con una acción efímera (por ejemplo, "Deshacer"). No se
    // persiste: si el usuario navega o recarga, la acción deja de estar disponible.
    toastAction: (msg, label, callback, timeout = 6000) => {
        const t = document.getElementById('toast');
        if (!t) return;
        if (ui._toastTimer) clearTimeout(ui._toastTimer);
        const close = () => {
            if (ui._toastTimer) clearTimeout(ui._toastTimer);
            ui._toastTimer = null;
            t.classList.remove('show', 'action');
        };
        t.innerHTML = `<span>${utils.esc(msg)}</span><button type="button" class="toast-action" data-toast-action>${utils.esc(label)}</button>`;
        t.classList.add('show', 'action');
        const button = t.querySelector('[data-toast-action]');
        if (button) {
            button.addEventListener('click', async () => {
                close();
                try {
                    await callback();
                } catch (error) {
                    console.error('Error en acción del toast:', error);
                    ui.toast('⚠️ No se pudo completar la acción');
                }
            }, { once: true });
        }
        ui._toastTimer = setTimeout(close, timeout);
    },
    getThemeIcon: () => document.body.className === 'dark' ? '☀️' : '🌙',
    buildRenderKey: (state, db) => [
        state.view,
        state.activeWeekId,
        state.activeSessionId,
        state.activeExerciseId,
        state.historyExercise,
        state.modal,
        JSON.stringify(state.setModal),
        state.analyticsPeriod,
        state.analyticsExerciseKey,
        state.planesPage || 0,
        state.planesQuery || '',
        state.historyPage || 0,
        state.historyQuery || '',
        state.analyticsObsPage || 0,
        state.recordsPage || 0,
        state.currentConflictIndex || 0,
        (state.conflictQueue || []).length,
        state.seasonPrepared?.season?.season_id || '',
        state.dialog ? `${state.dialog.title}|${state.dialog.message}` : '',
        state.form ? `${state.form.formId}|${Object.keys(state.form.errors || {}).join(',')}` : '',
        state.importPreview ? JSON.stringify(state.importPreview) : '',
        state.importSessionPreview ? JSON.stringify(state.importSessionPreview) : '',
        state.calendarMonth ? `${state.calendarMonth.year}-${state.calendarMonth.month}` : '',
        state.calendarSelectedDay || '',
        db?.modified_at || '',
        document.body.className
    ].join('|'),
    renderBaseView: async (state) => {
        switch (state.view) {
            case 'library': renderLibrary(ui); break;
            case 'week_result': {
                const { getDb } = await getUiDeps();
                renderWeekResult(ui,getDb(),state.activeWeekId);
                break;
            }
            case 'settings':
            case 'home': await ui.renderHome(); break;
            case 'summary': {
                const { getDb } = await getUiDeps();
                ui.app.innerHTML = summaryHtml(sessionSummary(getDb(), state.activeWeekId, state.activeSessionId));
                break;
            }
            case 'planes': await ui.renderPlanes(); break;
            case 'calendar': await ui.renderCalendar(); break;
            case 'week': await ui.renderWeek(); break;
            case 'session': await ui.renderSession(); break;
            case 'exercise': await ui.renderExercise(); break;
            case 'history': await ui.renderHistory(); break;
            case 'exercise_history': await ui.renderExerciseHistory(); break;
            case 'analytics': await ui.renderAnalytics(); break;
            default: await ui.renderHome(); updateWidget((await getUiDeps()).getDb());
        }
        ui.app.insertAdjacentHTML?.('beforeend', bottomNav(state.view));
    },
    render: async () => {
        const deps = await getUiDeps();
        if (deps.getState().view!=='exercise') ui.app?.classList?.remove('gym-large');
        ui._depsCache = deps;
        const state = deps.getState();
        const db = deps.getDb();
        const renderKey = ui.buildRenderKey(state, db);
        if (renderKey === ui._lastRenderKey) {
            state.renderCount = (state.renderCount || 0) + 1;
            return;
        }
        perf.begin('render');
        try {
            if (state.setModal) {
                const baseKey = ui.buildRenderKey({ ...state, setModal: null, modal: null }, db);
                if (baseKey !== ui._lastBaseKey || !ui.app.innerHTML) {
                    ui.app.innerHTML = '';
                    await ui.renderBaseView({ ...state, setModal: null, modal: null });
                    ui._lastBaseKey = baseKey;
                }
                await ui.renderSetModal();
            } else {
                ui.app.innerHTML = '';
                if (state.modal) {
                    await ui.renderModal();
                } else {
                    await ui.renderBaseView(state);
                }
                ui._lastBaseKey = ui.buildRenderKey({ ...state, setModal: null, modal: null }, db);
            }
            ui._lastRenderKey = renderKey;
        } finally {
            perf.end('render');
            state.renderCount = (state.renderCount || 0) + 1;
        }
    },
    syncRenderKey: () => {
        try {
            const deps = ui._depsCache;
            if (deps?.getState && deps?.getDb) {
                const state = deps.getState();
                ui._lastRenderKey = ui.buildRenderKey(state, deps.getDb());
                if (!state.setModal && !state.modal) {
                    ui._lastBaseKey = ui._lastRenderKey;
                }
            } else {
                ui._lastRenderKey = null;
            }
        } catch (_e) {
            ui._lastRenderKey = null;
        }
    },
    confirm: async (opts = {}) => {
        const deps = await getUiDeps();
        ui._depsCache = deps;
        // [T-20] Un confirm pendiente no puede quedar colgado si otro flujo
        // abre un modal: se resuelve como cancelado antes de sustituirlo.
        if (ui._confirmResolve) {
            const previous = ui._confirmResolve;
            ui._confirmResolve = null;
            previous(false);
        }
        return new Promise((resolve) => {
            ui._confirmResolve = resolve;
            const state = deps.getState();
            deps.setState({
                ...state,
                modal: 'confirm',
                dialog: {
                    title: opts.title || 'Confirmar',
                    message: opts.message || '',
                    confirmText: opts.confirmText || 'Confirmar',
                    cancelText: opts.cancelText || 'Cancelar',
                    danger: Boolean(opts.danger)
                }
            });
            ui._lastRenderKey = null;
            ui.render();
        });
    },
    resolveConfirm: async (accepted) => {
        const deps = await getUiDeps();
        const resolve = ui._confirmResolve;
        ui._confirmResolve = null;
        const state = deps.getState();
        deps.setState({ ...state, modal: null, dialog: null });
        ui._lastRenderKey = null;
        await ui.render();
        if (resolve) resolve(Boolean(accepted));
    },
    openForm: async (opts = {}) => {
        const deps = await getUiDeps();
        ui._depsCache = deps;
        if (ui._confirmResolve) {
            const previous = ui._confirmResolve;
            ui._confirmResolve = null;
            previous(false);
        }
        const state = deps.getState();
        deps.setState({
            ...state,
            modal: 'form',
            form: {
                formId: opts.formId,
                title: opts.title || 'Editar',
                submitLabel: opts.submitLabel || 'Guardar',
                fields: (opts.fields || []).map(field => ({ ...field, value: field.value ?? '' })),
                errors: {}
            }
        });
        ui._lastRenderKey = null;
        await ui.render();
        setTimeout(() => document.getElementById(`form_${opts.fields?.[0]?.name}`)?.focus?.(), 0);
    },
    closeForm: async () => {
        const deps = await getUiDeps();
        const state = deps.getState();
        deps.setState({ ...state, modal: null, form: null });
        ui._lastRenderKey = null;
        await ui.render();
    },
    submitForm: async () => {
        const deps = await getUiDeps();
        const state = deps.getState();
        const form = state.form;
        if (!form) return;
        const values = {};
        const errors = {};
        for (const field of form.fields) {
            const el = document.getElementById(`form_${field.name}`);
            const raw = el ? el.value : field.value;
            try {
                values[field.name] = validateFormField(field, raw);
                field.value = raw;
            } catch (e) {
                errors[field.name] = e.message;
                field.value = raw;
            }
        }
        if (Object.keys(errors).length) {
            deps.setState({ ...state, form: { ...form, fields: form.fields, errors } });
            ui._lastRenderKey = null;
            await ui.render();
            return;
        }
        const formId = form.formId;
        deps.setState({ ...state, modal: null, form: null });
        ui._lastRenderKey = null;
        const { actions } = await import('./actions.js');
        await actions.submitForm(formId, values);
    },
    renderConfirmDialog: (dialog) => `
        <div class="modal-overlay" data-action="closeModalOnOverlay">
            <div class="modal-content" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
                <h3 id="confirm-title">${utils.esc(dialog.title)}</h3>
                <p class="mt-m mb-m" style="white-space: pre-line;">${utils.esc(dialog.message)}</p>
                <div class="flex gap-s">
                    <button type="button" class="${dialog.danger ? 'danger' : 'primary'} w-full" data-action="confirmDialogYes">${utils.esc(dialog.confirmText)}</button>
                    <button type="button" class="ghost w-full" data-action="confirmDialogNo">${utils.esc(dialog.cancelText)}</button>
                </div>
            </div>
        </div>`,
    renderFormDialog: (form) => `
        <div class="modal-overlay" data-action="closeModalOnOverlay">
            <form class="modal-content" role="dialog" aria-modal="true" aria-labelledby="form-title" data-submit-action="submitGenericForm">
                <h3 id="form-title">${utils.esc(form.title)}</h3>
                <div class="mt-m">
                    ${form.fields.map((field) => {
                        const error = form.errors?.[field.name];
                        const id = `form_${field.name}`;
                        const errId = `${id}_error`;
                        const describedBy = error ? ` aria-describedby="${errId}" aria-invalid="true"` : '';
                        const control = (() => {
                            if (field.type === 'textarea') {
                                return `<textarea id="${id}" rows="${field.rows || 3}" maxlength="${field.maxLength || 500}" placeholder="${utils.esc(field.placeholder || '')}"${describedBy}>${utils.esc(field.value ?? '')}</textarea>`;
                            }
                            if (field.type === 'select') {
                                return `<select id="${id}"${describedBy}>${(field.options || []).map(opt => `<option value="${utils.esc(opt.value)}" ${String(opt.value) === String(field.value) ? 'selected' : ''}>${utils.esc(opt.label)}</option>`).join('')}</select>`;
                            }
                            const inputType = field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
                            return `<input id="${id}" type="${inputType}" ${field.type === 'number' ? `min="${field.min ?? ''}" max="${field.max ?? ''}" step="${field.step ?? 'any'}"` : ''} maxlength="${field.maxLength || 500}" value="${utils.esc(field.value ?? '')}" placeholder="${utils.esc(field.placeholder || '')}"${field.required ? ' required' : ''}${describedBy}>`;
                        })();
                        return `<label class="form-field${field.hidden ? ' hidden' : ''}" for="${id}">${utils.esc(field.label)}${field.required ? ' <span aria-hidden="true">*</span>' : ''}
                            ${control}
                            ${error ? `<span class="field-error" id="${errId}" role="alert">${utils.esc(error)}</span>` : ''}
                        </label>`;
                    }).join('')}
                </div>
                <div class="flex gap-s mt-m">
                    <button type="submit" class="primary w-full">${utils.esc(form.submitLabel)}</button>
                    <button type="button" class="ghost w-full" data-action="closeForm">Cancelar</button>
                </div>
            </form>
        </div>`,
    closeSetModalOverlay: () => {
        try {
            if (typeof ui.app.querySelectorAll === 'function') {
                ui.app.querySelectorAll('.modal-overlay').forEach(el => el.remove());
            } else if (typeof ui.app.removeChild === 'function') {
                while (ui.app.lastElementChild && ui.app.lastElementChild.classList?.contains('modal-overlay')) {
                    ui.app.removeChild(ui.app.lastElementChild);
                }
            }
        } catch (_e) { /* noop */ }
    },
    patchSetRow: (setIndex, { reps, load, isDone } = {}) => {
        try {
            const repsInput = document.getElementById(`reps_${setIndex}`);
            const loadInput = document.getElementById(`load_${setIndex}`);
            if (reps !== undefined && repsInput) repsInput.value = reps ?? '';
            if (load !== undefined && loadInput) loadInput.value = load ?? '';
            const row = repsInput?.closest?.('.set-row') || loadInput?.closest?.('.set-row');
            const btn = row?.querySelector?.('.check-btn');
            if (btn && isDone !== undefined) {
                btn.classList.toggle('done', Boolean(isDone));
                btn.textContent = isDone ? '✔' : '○';
            }
        } catch (_e) { /* noop */ }
    },
    renderTimerBar: () => {
        const t = restTimer.get();
        return `
            <div class="rest-timer ${t.running ? 'active' : ''}" id="rest_timer_bar" role="timer" ${t.running ? '' : 'hidden'}>
                <span class="rest-timer-display" id="rest_timer_display">${restTimer.format(t.remaining)}</span>
                <div class="flex gap-s">
                    <button type="button" class="ghost small" data-action="restTimerToggle" id="rest_timer_toggle" aria-label="${t.paused ? 'Reanudar temporizador' : 'Pausar temporizador'}" aria-pressed="${t.paused}">${t.paused ? '▶' : '⏸'}</button>
                    <button type="button" class="ghost small" data-action="restTimerCancel" aria-label="Cancelar temporizador">✕</button>
                </div>
                <div class="rest-timer-presets">
                    <button type="button" class="ghost small" data-action="restTimerStart" data-seconds="60">60s</button>
                    <button type="button" class="ghost small" data-action="restTimerStart" data-seconds="90">90s</button>
                    <button type="button" class="ghost small" data-action="restTimerStart" data-seconds="120">120s</button>
                </div>
            </div>`;
    },
    // [AUD26-1/U-8] Barra de descanso a nivel de app: se monta UNA vez,
    // fuera de #app (hijo directo de <body>), para que sobreviva a los
    // re-renders de vista y sea visible desde cualquier pantalla (antes sólo
    // se renderizaba en Semana/Sesión/Ejercicio y en Home/Planes/Calendario
    // el timer corría invisible). position:fixed ya la ancla abajo.
    ensureTimerBar: () => {
        try {
            if (typeof document === 'undefined' || !document.body) return;
            if (document.getElementById('rest_timer_root')) return;
            const root = document.createElement('div');
            root.id = 'rest_timer_root';
            root.innerHTML = ui.renderTimerBar();
            document.body.appendChild(root);
        } catch (_e) { /* noop: entornos sin DOM completo nunca deben romper el render */ }
    },
    bindTimerBar: () => {
        if (ui._timerBound) return;
        ui._timerBound = true;
        const apply = (t) => {
            try {
                const bar = document.getElementById('rest_timer_bar');
                const display = document.getElementById('rest_timer_display');
                const toggle = document.getElementById('rest_timer_toggle');
                if (!bar || !display) return;
                if (t.running) {
                    bar.hidden = false;
                    bar.classList.add('active');
                    display.textContent = restTimer.format(t.remaining);
                    if (toggle) {
                        toggle.textContent = t.paused ? '▶' : '⏸';
                        toggle.setAttribute('aria-label', t.paused ? 'Reanudar temporizador' : 'Pausar temporizador');
                        toggle.setAttribute('aria-pressed', String(Boolean(t.paused)));
                    }
                } else {
                    bar.hidden = true;
                    bar.classList.remove('active');
                }
            } catch (_e) { /* noop */ }
        };
        restTimer.subscribe(apply);
        // [AUD26-1/U-8] Aplicar el estado actual al vincular: si restore()
        // rearmó el timer antes del bind, la barra arranca ya visible.
        apply(restTimer.get());
    },
    // [C.4] Texto de búsqueda de cada tarjeta, única fuente para el filtro de render.
    weekSearchText: (w) => [
        `semana ${w.week?.week_number ?? ''}`,
        w.week?.source || '',
        w.week?.notes || '',
        ...(w.sessions || []).map(s => s.title || '')
    ].join(' ').toLowerCase(),
    exerciseSearchText: (variant) => [
        variant.display_name || '',
        variant.equipment_name || '',
        variant.exercise_key || ''
    ].join(' ').toLowerCase(),
    // [C.4] El buscador escribe en el estado y repinta la lista completa.
    // Se debuncea para no solapar renders y se restaura el foco porque el
    // innerHTML sustituye el nodo del input.
    setListQuery: (key, value, inputAction, caret = null) => {
        if (ui._queryTimer) clearTimeout(ui._queryTimer);
        ui._queryTimer = setTimeout(async () => {
            ui._queryTimer = null;
            const { getState, setState } = await getUiDeps();
            const state = getState();
            if ((state[key] || '') === value) return;
            // [T-12] Al cambiar el filtro la lista se acorta: mantener la
            // página actual dejaría al usuario en una página vacía.
            const pageKey = key === 'planesQuery' ? 'planesPage' : key === 'historyQuery' ? 'historyPage' : null;
            setState({ ...state, [key]: value, ...(pageKey ? { [pageKey]: 0 } : {}) });
            await ui.render();
            const input = document.querySelector(`[data-input-action="${inputAction}"]`);
            if (input) {
                input.focus();
                const position = Number.isFinite(caret) ? Math.max(0, Math.min(caret, value.length)) : value.length;
                try { input.setSelectionRange(position, position); } catch (_e) { /* noop */ }
            }
        }, 120);
    },
    filterSeasonPriorities: (input) => {
        try {
            const query = String(input.value || '').trim().toLowerCase();
            const form = input.closest?.('form') || input.closest?.('.modal-content');
            if (!form || typeof form.querySelectorAll !== 'function') return;
            form.querySelectorAll('label').forEach((label) => {
                const checkbox = label.querySelector('input[name="season_priority"]');
                if (!checkbox) return;
                const text = label.textContent.toLowerCase();
                label.style.display = !query || text.includes(query) ? '' : 'none';
            });
        } catch (_e) { /* noop */ }
    },
    renderHome: async () => {
        const { getState, getDb } = await getUiDeps();
        const state = getState();
        const settings = state.view === 'settings';
        ui.app.innerHTML = `
            <header>
                <h1>${settings ? 'Ajustes' : 'Strength Tracker'}</h1>
                <div class="flex gap-s">
                    <button type="button" class="icon-btn ghost" data-action="openHelp" title="Ayuda" aria-label="Abrir ayuda" style="color: var(--danger); font-size: 1.35rem; font-weight: 800;">?</button>
                    <button type="button" class="icon-btn ghost" data-action="toggleTheme" title="Cambiar tema" aria-label="Cambiar tema" style="font-size: 1.35rem;">${ui.getThemeIcon()}</button>
                </div>
            </header>
            <div class="container">
                ${settings ? healthSettings() : `${dashboardHtml(getDb())}
                <div class="nav-tiles">
                <button type="button" class="nav-tile" data-action="openPlanes" aria-label="Abrir Mis Planes">
                    <div class="nav-tile-icon" aria-hidden="true">📝</div>
                    <div class="nav-tile-body">
                        <div class="nav-tile-title">Mis Planes</div>
                        <div class="nav-tile-desc">Gestiona tus semanas y entrenamientos</div>
                    </div>
                </button>

                <button type="button" class="nav-tile" data-action="openAnalytics">
                    <div class="nav-tile-icon" aria-hidden="true">📈</div>
                    <div class="nav-tile-body">
                        <div class="nav-tile-title">Mi progreso</div>
                        <div class="nav-tile-desc">Análisis, historial y récords</div>
                    </div>
                </button>
                <button type="button" class="nav-tile" data-action="openCalendar" aria-label="Abrir Calendario de entrenamientos">
                    <div class="nav-tile-icon" aria-hidden="true">📅</div>
                    <div class="nav-tile-body">
                        <div class="nav-tile-title">Calendario</div>
                        <div class="nav-tile-desc">Planificado, completado y vencido</div>
                    </div>
                </button>
                </div>

                `}
                <div class="config-divider" role="separator" aria-label="Configuración">Configuración</div>

                <div class="settings-grid">
                    <button type="button" class="setting-tile" data-action="openBackups" aria-label="Abrir Backups">
                        <div class="setting-tile-icon" aria-hidden="true">💾</div>
                        <div class="setting-tile-title">Backups</div>
                    </button>
                    <button type="button" class="setting-tile" data-action="openImport" aria-label="Importar Plan">
                        <div class="setting-tile-icon" aria-hidden="true">📥</div>
                        <div class="setting-tile-title">Importar</div>
                    </button>
                    <button class="setting-tile" data-action="library"><span class="setting-tile-icon" aria-hidden="true">📚</span><span class="setting-tile-title">Biblioteca</span></button>
                    ${settings ? `<button class="secondary vibration-pref" data-action="toggleSaveVibration" aria-pressed="${utils.hapticsEnabled()}">Vibración al guardar series y sesiones · ${utils.hapticsEnabled() ? 'Sí' : 'No'}</button>` : ''}
                </div>
            </div>
            ${settings ? '' : '<button type="button" class="fab" data-action="createManualWeek" aria-label="Crear nueva semana vacía" title="Crear semana">＋</button>'}
        `;
    },
    renderPlanes: async () => {
        const { getDb, getState } = await getUiDeps();
        const db = getDb();
        const state = getState();
        const allWeeks = Object.values(db.weeks).sort((a,b) => b.week.week_number - a.week.week_number);
        // [C.4] El filtro se aplica ANTES del paginado. Antes se escondían nodos
        // del DOM ya recortado a la página visible: los resultados que estaban
        // en páginas posteriores eran inalcanzables desde el buscador.
        const query = String(state.planesQuery || '').trim().toLowerCase();
        const weeks = query ? allWeeks.filter(w => ui.weekSearchText(w).includes(query)) : allWeeks;
        const page = state.planesPage || 0;
        const visible = weeks.slice(0, (page + 1) * PAGE_SIZE);
        const remaining = weeks.length - visible.length;
        ui.app.innerHTML = `
            <header>
                <button type="button" class="ghost" data-action="goHome" aria-label="Volver al inicio">← Volver</button>
                <h3>Mis Planes</h3>
                <div class="flex gap-s">
                    <button type="button" class="icon-btn secondary" data-action="openCalendar" aria-label="Abrir calendario">📅</button>
                    <button type="button" class="icon-btn ghost" data-action="toggleTheme" aria-label="Cambiar tema">${ui.getThemeIcon()}</button>
                </div>
            </header>
            <div class="container">
                <div class="flex justify-between align-center mb-m">
                    <span class="text-small text-muted">${query
                        ? `${weeks.length} de ${allWeeks.length} semanas coinciden`
                        : `${weeks.length} ${weeks.length === 1 ? 'semana registrada' : 'semanas registradas'}`}</span>
                    <div class="flex gap-s">
                        <button type="button" class="primary small" data-action="createManualWeek" aria-label="Crear nueva semana">+ Nueva Semana</button>
                    </div>
                </div>
                ${allWeeks.length > PAGE_SIZE ? `<input type="search" class="list-search" placeholder="Buscar semana..." data-input-action="filterPlanes" aria-label="Buscar semana" value="${utils.esc(state.planesQuery || '')}" style="width:100%; margin-bottom:12px;">` : ''}
                <div class="flex-col gap-m">
                    ${weeks.length === 0 ? (query
                        ? '<div class="card text-center text-muted" style="padding: 36px 16px;">Ninguna semana coincide con la búsqueda.</div>'
                        : '<div class="card text-center text-muted" style="padding: 36px 16px;">No hay planes todavía.<br><span class="text-small mt-s display-block">Pulsa "+ Nueva Semana" o importa un archivo JSON.</span></div>') : ''}
                    ${visible.map(w => {
                        const allDone = w.sessions.length > 0 && w.sessions.every(s => s.session_completion.status === 'completed');
                        return `
                        <div class="card ${allDone ? 'active' : ''}" data-action="openWeek" data-week-id="${utils.esc(w.week.week_id)}" role="button" tabindex="0" aria-label="Abrir semana ${utils.esc(w.week.week_number)}" style="cursor: pointer;">
                            <div class="flex justify-between align-center mb-s">
                                <h3>Semana ${utils.esc(w.week.week_number)}</h3>
                                <span class="badge ${allDone ? 'completed' : ''}">${utils.esc(w.week.source || 'Manual')}</span>
                            </div>
                            <p class="text-small">${utils.esc(w.week.notes || 'Sin notas')}</p>
                            <div class="text-small text-muted mt-s">
                                ${w.sessions.length} ${w.sessions.length === 1 ? 'sesión' : 'sesiones'}
                            </div>
                        </div>`;
                    }).join('')}
                    ${remaining > 0 ? `<button type="button" class="secondary w-full" data-action="loadMorePlanes">Ver más (${remaining} restantes)</button>` : ''}
                </div>
            </div>
        `;
    },
    renderCalendar: async () => {
        const { getDb, getState } = await getUiDeps();
        const db = getDb();
        const state = getState();
        const now = new Date();
        const current = state.calendarMonth || { year: now.getFullYear(), month: now.getMonth() };
        const month = calendar.buildMonth(db, current.year, current.month);
        const monthNames = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
        const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
        const firstWeekday = (new Date(month.year, month.month, 1, 12).getDay() + 6) % 7;
        const selectedDate = state.calendarSelectedDay || null;
        const selectedDay = selectedDate ? month.days.find(item => item.date === selectedDate) : null;

        const labelsFor = (day) => {
            const labels = [];
            if (day.planned.length) labels.push(`${day.planned.length} plan`);
            if (day.completedPlanned.length) labels.push(`${day.completedPlanned.length} hecha`);
            if (day.completedUnplanned.length) labels.push(`${day.completedUnplanned.length} fuera`);
            if (day.overdue.length) labels.push(`${day.overdue.length} vencida`);
            return labels;
        };
        const classesFor = (day) => {
            // [AUD26-1/S-7] Un único estado de datos por celda, prioritario:
            // hecho > vencido > planificado. "Fuera de plan" se integra en
            // "hecho"; el detalle fino sigue en las etiquetas y en el
            // desglose del día seleccionado. Antes se apilaban hasta 4
            // decoraciones a la vez (fondo+borde+sombra+outline).
            const classes = ['calendar-day'];
            if (day.completedPlanned.length || day.completedUnplanned.length) classes.push('done');
            else if (day.overdue.length) classes.push('overdue');
            else if (day.planned.length) classes.push('planned');
            if (day.isToday) classes.push('today');
            if (day.date === selectedDate) classes.push('selected');
            return classes.join(' ');
        };
        const dayCell = (day) => {
            const labels = labelsFor(day);
            const hasSessions = labels.length > 0;
            const aria = `${day.date}${day.isToday ? ', hoy' : ''}${labels.length ? `, ${labels.join(', ')}` : ', sin sesiones'}`;
            const content = `<span class="calendar-day-number">${Number(day.date.slice(8))}</span>${day.isToday ? '<span class="calendar-today-label">Hoy</span>' : ''}${labels.length ? `<span class="calendar-day-meta">${utils.esc(labels.join(' · '))}</span>` : ''}`;
            return hasSessions
                ? `<button type="button" role="gridcell" class="${classesFor(day)}" data-action="selectCalendarDay" data-date="${day.date}" aria-label="${utils.esc(aria)}" aria-pressed="${day.date === selectedDate}">${content}</button>`
                : `<div role="gridcell" class="${classesFor(day)}" aria-label="${utils.esc(aria)}">${content}</div>`;
        };

        let selectedHtml = '';
        if (selectedDay) {
            const entries = new Map();
            const overdueKeys = new Set(selectedDay.overdue.map(ref => `${ref.week_id}:${ref.session_id}`));
            const add = (ref, label) => {
                const key = `${ref.week_id}:${ref.session_id}`;
                if (!entries.has(key)) entries.set(key, { ref, labels: [] });
                entries.get(key).labels.push(label);
            };
            selectedDay.planned.forEach(ref => add(ref, overdueKeys.has(`${ref.week_id}:${ref.session_id}`) ? 'Vencida' : 'Planificada'));
            selectedDay.completedPlanned.forEach(ref => add(ref, 'Completada en plan'));
            selectedDay.completedUnplanned.forEach(ref => add(ref, 'Completada fuera de plan'));
            const list = [...entries.values()];
            selectedHtml = `<section class="card mt-m">
                <h3>${utils.esc(utils.formatDate(selectedDay.date))}</h3>
                ${list.length
                    ? `<div class="flex-col gap-s mt-s">${list.map(({ ref, labels }) => `<button type="button" class="secondary w-full" data-action="openCalendarSession" data-week-id="${utils.esc(ref.week_id)}" data-session-id="${utils.esc(ref.session_id)}"><span>${utils.esc(ref.title)}</span><span class="text-small text-muted">Semana ${utils.esc(ref.week_number || '?')} · ${utils.esc(labels.join(' · '))}</span></button>`).join('')}</div>`
                    : '<p class="text-small text-muted">Sin sesiones este día.</p>'}
            </section>`;
        }

        // [AUD26-1/U-9b] El grid ARIA exige filas: se agrupan las celdas del
        // mes (con los huecos de margen) en role="row" de exactamente 7
        // celdas role="gridcell". Sin filas, la navegación de TalkBack rota.
        const emptyCell = '<div class="calendar-day empty" role="gridcell" aria-hidden="true"></div>';
        const trailEmpty = (7 - ((firstWeekday + month.days.length) % 7)) % 7;
        const allCells = [
            ...Array.from({ length: firstWeekday }, () => emptyCell),
            ...month.days.map(day => dayCell(day)),
            ...Array.from({ length: trailEmpty }, () => emptyCell)
        ];
        const rowsHtml = [];
        for (let i = 0; i < allCells.length; i += 7) {
            rowsHtml.push(`<div class="calendar-row" role="row">${allCells.slice(i, i + 7).join('')}</div>`);
        }

        ui.app.innerHTML = `
            <header>
                <button type="button" class="ghost" data-action="goHome" aria-label="Volver al inicio">← Volver</button>
                <h3>Calendario</h3>
                <button type="button" class="icon-btn ghost" data-action="toggleTheme" aria-label="Cambiar tema">${ui.getThemeIcon()}</button>
            </header>
            <div class="container">
                <div class="flex justify-between align-center mb-m">
                    <button type="button" class="icon-btn ghost" data-action="shiftCalendarMonth" data-delta="-1" aria-label="Mes anterior">←</button>
                    <h3 aria-live="polite" style="text-transform:capitalize;">${utils.esc(monthNames[month.month])} ${month.year}</h3>
                    <button type="button" class="icon-btn ghost" data-action="shiftCalendarMonth" data-delta="1" aria-label="Mes siguiente">→</button>
                </div>
                <div class="flex justify-between align-center mb-m">
                    <span class="text-small text-muted">${month.counts.planned} plan · ${month.counts.completed} hechas · ${month.counts.completedUnplanned} fuera · ${month.counts.overdue} vencidas</span>
                    <button type="button" class="secondary small" data-action="calendarToday">Hoy</button>
                </div>
                <div class="calendar-grid" role="grid" aria-label="Calendario de ${utils.esc(monthNames[month.month])} ${month.year}">
                    <div class="calendar-row" role="row">${weekdays.map(name => `<div class="calendar-weekday" role="columnheader">${name}</div>`).join('')}</div>
                    ${rowsHtml.join('')}
                </div>
                <div class="calendar-legend mt-m">
                    <span><i class="legend-dot planned"></i>Planificado</span>
                    <span><i class="legend-dot done"></i>Hecho</span>
                    <span><i class="legend-dot overdue"></i>Vencido</span>
                </div>
                ${selectedHtml}
                ${month.counts.planned + month.counts.completed === 0 ? '<p class="text-small text-muted text-center mt-m">No hay sesiones programadas ni completadas en este mes.</p>' : ''}
            </div>
        `;
    },
    renderWeek: async () => {
        const { getState } = await getUiDeps();
        const state = getState();
        const w = await logic.getWeek(state.activeWeekId);
        if(!w) {
            const { actions } = await import('./actions.js');
            actions.goHome();
            return;
        }
        ui.app.innerHTML = `
            <header>
                <button type="button" class="ghost" data-action="goHome">← Volver</button>
                <h3>S ${utils.esc(w.week.week_number)}</h3>
                <div class="flex gap-s">
                    <button type="button" class="icon-btn ghost" data-action="toggleTheme" aria-label="Cambiar tema">${ui.getThemeIcon()}</button>
                </div>
            </header>
            <div class="container">
                <div class="flex justify-between mb-m">
                    <button class="primary small" data-action="weekResult">Revisar semana</button>
                    <button class="danger small" data-action="deleteWeek" data-week-id="${utils.esc(w.week.week_id)}" aria-label="Borrar semana">Borrar</button>
                </div>
                ${w.sessions.length === 0 ? '<div class="card text-center text-muted">Semana vacía</div>' : ''}
                ${w.sessions.map(s => {
                    const st = s.session_completion.status;
                    return `
                    <div class="card ${st === 'in_progress' ? 'active' : ''}">
                        <div class="flex justify-between mb-m">
                            <h3>${utils.esc(s.title || 'Entreno')}</h3>
                            <span class="badge ${st}">${utils.esc(statusLabel(st))}</span>
                        </div>
                        <p class="text-small note-text mb-m">${utils.esc(s.goal_summary || '')}</p>
                        <label class="text-small text-muted display-block mb-m">Fecha programada
                            <input type="date" value="${utils.esc(s.scheduled_date || '')}" data-change-action="updateScheduledDate" data-week-id="${utils.esc(w.week.week_id)}" data-session-id="${utils.esc(s.session_id)}">
                        </label>
                        <div class="flex gap-s">
                            <button class="primary w-full" data-action="openSession" data-session-id="${utils.esc(s.session_id)}">
                                ${st === 'completed' ? 'Ver Resultados' : 'Abrir Sesión'}
                            </button>
                            <button class="secondary small" data-action="exportSession" data-week-id="${utils.esc(w.week.week_id)}" data-session-id="${utils.esc(s.session_id)}" aria-label="Exportar día en JSON">JSON</button>
                        </div>
                    </div>`;
                }).join('')}
                <button class="secondary w-full mt-m" data-action="addSessionToWeek" data-week-id="${utils.esc(w.week.week_id)}">
                    + Añadir Día (Ad-hoc)
                </button>
            </div>
        `;
        ui.bindTimerBar();
    },
    // [T-35] Tiempo transcurrido desde started_at, sin depender de un render.
    formatElapsed: (startedAt) => {
        const start = new Date(startedAt).getTime();
        const elapsed = Date.now() - start;
        if (!Number.isFinite(elapsed) || elapsed < 0) return '—';
        const totalMinutes = Math.floor(elapsed / 60000);
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return hours > 0 ? `${hours} h ${String(minutes).padStart(2, '0')} min` : `${minutes} min`;
    },
    startSessionChrono: (startedAt) => {
        ui.stopSessionChrono();
        if (!startedAt || typeof setInterval !== 'function') return;
        const update = () => {
            const el = document.getElementById('session_chrono');
            if (!el) {
                ui.stopSessionChrono();
                return false;
            }
            el.textContent = ui.formatElapsed(startedAt);
            return true;
        };
        if (update()) ui._chronoTimer = setInterval(update, 30000);
    },
    stopSessionChrono: () => {
        if (ui._chronoTimer) clearInterval(ui._chronoTimer);
        ui._chronoTimer = null;
    },
    renderSession: async () => {
        const { getState } = await getUiDeps();
        const state = getState();
        const wId = state.activeWeekId;
        const sId = state.activeSessionId;
        const s = await logic.getSession(wId, sId);
        if (!s) {
            const { actions } = await import('./actions.js');
            actions.openWeek(wId);
            return;
        }
        const locked = s.session_completion.status === 'completed';
        const total = s.exercises.reduce((n, ex) => n + Math.max(logic.getResolvedPlan(ex).length, ex.execution.sets.length), 0);
        const logged = s.exercises.reduce((n, ex) => n + ex.execution.sets.filter(set => set.reps > 0).length, 0);
        ui.app.innerHTML = `
            <header>
                <button class="ghost" data-action="openWeek" data-week-id="${utils.esc(wId)}">← Semana</button>
                <h3>${utils.esc(s.title || 'Sesión')}</h3>
                <div class="flex gap-s">
                    <button type="button" class="icon-btn ghost" data-action="toggleTheme" aria-label="Cambiar tema">${ui.getThemeIcon()}</button>
                </div>
            </header>
            <div class="container">
                <div class="mb-m">
                    <div class="flex justify-between align-center">
                        <h2>${utils.esc(s.title || 'Sin Título')}</h2>
                        <button type="button" class="ghost small" data-action="editSession">✎ Editar</button>
                    </div>
                    ${total ? `<label class="text-small">${logged} de ${total} series registradas<progress max="${total}" value="${logged}"></progress></label>` : ''}
                    <p class="text-small text-muted">Duración: ~${utils.esc(s.estimated_duration_min || '?')} min · Objetivo: ${utils.esc(s.goal_summary || '—')}${!locked && s.session_completion.started_at ? ` · Tiempo: <span id="session_chrono">${ui.formatElapsed(s.session_completion.started_at)}</span>` : ''}</p>
                    <button type="button" class="ghost small mb-s" data-action="exportSession" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" aria-label="Exportar día en JSON">Exportar día</button>
                    <label class="text-small text-muted display-block">Fecha programada
                        <input type="date" value="${utils.esc(s.scheduled_date || '')}" data-change-action="updateScheduledDate" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}">
                    </label>
                </div>
                ${s.exercises.map(ex => {
                    const plan = logic.getResolvedPlan(ex);
                    const setsDone = ex.execution.sets.filter(x => x.reps > 0).length;
                    // [C.5] Series extra pueden superar el plan: sin el Math.max
                    // el contador llegaba a mostrarse como "4 / 3 Sets".
                    const totalSets = Math.max(plan.length, ex.execution.sets.length);
                    const done = ex.completion.status === 'completed';
                    const unassigned = isUnassignedMachine(ex);
                    return `
                    <div class="card" style="border-left: 4px solid ${done ? 'var(--accent)' : 'transparent'}">
                        <div class="flex justify-between">
                            <h3 style="${done ? 'opacity:0.6':''}">${utils.esc(ex.name)}${ex.superset?' · Superserie '+utils.esc(ex.superset):''}</h3>
                            ${ex.target_1rm ? `<span class="badge">1RM: ${utils.esc(ex.target_1rm.value)}</span>` : ''}
                        </div>
                        <div class="text-small text-muted mt-m mb-m">
                            ${utils.esc(ex.equipment_csv_name || ex.machine_name || 'General')}
                            ${unassigned ? '<span class="badge" style="margin-left:8px;color:var(--danger);">Máquina sin asignar</span>' : ''}
                        </div>
                        <div class="flex justify-between align-center">
                            <span class="text-small font-bold">${setsDone} / ${totalSets} Sets</span>
                            <button class="primary small" data-action="openExercise" data-exercise-id="${utils.esc(ex.exercise_id)}">
                                ${done ? 'Revisar' : 'Entrenar'}
                            </button>
                        </div>
                    </div>`;
                }).join('')}
                ${!locked ? `
                    <button class="primary w-full mb-s" data-action="sessionLibrary">Añadir desde Biblioteca</button>
                    <button class="secondary w-full mb-m" data-action="addNewExerciseToSession" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}">
                        + Añadir Ejercicio Extra
                    </button>
                ` : ''}
                ${!locked ? `
                    <div class="card">
                        <label id="session_notes_label" for="session_notes_input" class="text-small text-muted mb-m display-block">Notas de la sesión</label>
                        <textarea id="session_notes_input" rows="3" placeholder="Cómo te sentiste..."
                            data-change-action="updateSessionNote" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}">${utils.esc(s.session_notes || '')}</textarea>
                    </div>
                ` : (s.session_notes ? `
                    <div class="card">
                        <label class="text-small text-muted mb-m display-block">Notas de la sesión</label>
                        <p class="text-small note-text">${utils.esc(s.session_notes)}</p>
                    </div>
                ` : '')}
                <div class="mt-m pt-m" style="border-top:1px solid var(--border)">
                    ${locked 
                        ? `<button type="button" class="secondary w-full" data-action="viewReport">Ver resumen</button>
                           <button type="button" class="ghost w-full mt-s" data-action="reopenSession">↩ Reabrir sesión</button>`
                        : `<button type="button" class="primary w-full" data-action="finishSession">Finalizar Sesión</button>`
                    }
                </div>
            </div>
        `;
        ui.bindTimerBar();
        ui.startSessionChrono(!locked ? s.session_completion.started_at : null);
    },
    renderExercise: async () => {
        const { getState,getDb } = await getUiDeps();
        const state = getState();
        const wId = state.activeWeekId;
        const sId = state.activeSessionId;
        const exId = state.activeExerciseId;
        const ex = await logic.getExercise(wId, sId, exId);
        const session = await logic.getSession(wId, sId);
        if (!ex || !session) {
            const { actions } = await import('./actions.js');
            actions.openSession(sId);
            return;
        }
        const locked = session.session_completion.status === 'completed';
        const planArr = logic.getResolvedPlan(ex);
        const execArr = ex.execution.sets;
        const totalRows = Math.max(planArr.length, execArr.length);
        const references=seriesReferences(getDb(),session,ex,totalRows);
        const nextEx = await logic.getNextExercise(wId, sId, exId);
        const unassigned = isUnassignedMachine(ex);
        // [REVISIÓN Chew 2026-12] Sesión completada: recomendaciones y notas
        // siguen visibles en solo-lectura (antes la tarjeta entera se
        // ocultaba y en modo consulta se perdía el acceso al dato).
        ui.app.innerHTML = `
            <header>
                <button class="ghost" data-action="openSession" data-session-id="${utils.esc(sId)}">← Volver</button>
                ${locked
                    ? `<span class="badge ${ex.completion.status === 'completed' ? 'completed' : ''}" title="Sesión completada: solo lectura">${ex.completion.status === 'completed' ? '✔ Hecho' : '○ Pendiente'}</span>`
                    : `<button class="${ex.completion.status === 'completed' ? 'secondary' : 'ghost'}" data-action="toggleComplete" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" data-exercise-id="${utils.esc(exId)}">
                    ${ex.completion.status === 'completed' ? '✔ Hecho' : 'Marcar Fin'}
                </button>`}
            </header>
            <div class="container">
                <h2 class="mb-m">${utils.esc(ex.name)}</h2>
                ${!locked ? quickHtml(getDb(),session,ex,planArr,wId) : ''}
                ${!locked ? gymPanel(getDb(),ex,planArr) : ''}
                ${ex.progression ? `<p class="card"><strong>Progresión</strong> · ${utils.esc(ex.progression)}</p>` : ''}
                <div class="text-small text-muted mb-m">
                    Máquina: ${utils.esc(ex.equipment_csv_name || ex.machine_name || 'Sin máquina')}
                    ${unassigned ? '<span class="badge" style="margin-left:8px;color:var(--danger);">Máquina sin asignar</span>' : ''}
                </div>
                ${!locked ? `
                <div class="card exercise-notes15">
                    <div class="flex justify-between align-center mb-m">
                        <button type="button" class="ghost small" data-action="openExerciseHistory" data-ex-key="${utils.esc(analytics.exerciseKey(ex))}">
                            📊 Historial
                        </button>
                    </div>
                    <label id="ex_notes_label" for="ex_notes_input" class="text-small text-muted mb-m display-block">Notas y recomendaciones</label>
                    <textarea id="ex_notes_input" rows="4" placeholder="Sensaciones, ajustes, tempo, objetivos..."
                        data-change-action="updateExerciseNote" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" data-exercise-id="${utils.esc(exId)}">${utils.esc(ex.notes || ex.recommendations || '')}</textarea>
                </div>` : `
                <div class="card">
                    <div class="flex justify-between align-center mb-m">
                        <button type="button" class="ghost small" data-action="openExerciseHistory" data-ex-key="${utils.esc(analytics.exerciseKey(ex))}">
                            📊 Historial
                        </button>
                    </div>
                    <label class="text-small text-muted mb-m display-block">Notas y recomendaciones</label>
                    <p class="text-small">${utils.esc(ex.notes || ex.recommendations || '') || '—'}</p>
                </div>`}
                <div class="card" id="series16">
                    <div class="set-row header">
                        <div class="text-center">#</div>
                        <div class="text-center" style="border-right:1px solid var(--border)">Plan</div>
                        <div class="text-center">Real (Reps/Kg)</div>
                        <div class="text-center"></div>
                    </div>
                    ${Array.from({length: totalRows}).map((_, i) => {
                        const p = (!execArr[i]?.is_extra && planArr[execArr[i]?.plan_index ?? i]) || { reps: '-', load: '-', unit: '' };
                        const e = execArr[i] || { reps: null, load: null };
                        const showReps = (e.reps !== null && e.reps !== '') ? e.reps : (p.reps !== '-' ? p.reps : '');
                        const showLoad = (e.load !== null && e.load !== '') ? e.load : (p.load !== '-' ? p.load : '');
                        // [C.1] Misma regla que el contador "n / m": una serie sólo
                        // está completada si tiene reps registradas > 0.
                        const isDone = e.reps !== null && e.reps > 0;
                        return `
                        ${referenceHtml(references[i],e,i)}
                        ${e.drop?'<small>Serie descendente</small>':''}
                        ${e.equipment_name ? `<small class="text-muted">${utils.esc(e.equipment_name)}</small>` : ''}
                        <div class="set-row">
                            <div class="text-center font-bold text-muted">${i+1}</div>
                            <div class="plan-col">
                                <span style="font-size:1.1rem; font-weight:700">${utils.esc(p.reps)}</span>
                                <span class="text-small text-muted">${utils.esc(p.load)}</span>
                            </div>
                            <div class="flex gap-s set-row-inputs">
                                <input type="text" inputmode="numeric" enterkeyhint="next" id="reps_${i}" class="stat-input" placeholder="Reps"
                                    aria-label="Repeticiones de la serie ${i + 1}"
                                    value="${utils.esc(showReps)}" ${locked ? 'disabled' : ''}
                                    ${locked ? '' : `data-change-action="updateSetReps" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" data-exercise-id="${utils.esc(exId)}" data-set-idx="${i}"`}>
                                <input type="text" inputmode="decimal" enterkeyhint="done" id="load_${i}" class="stat-input" placeholder="Kg"
                                    aria-label="Carga en kg de la serie ${i + 1}"
                                    value="${utils.esc(showLoad)}" ${locked ? 'disabled' : ''}
                                    ${locked ? '' : `data-change-action="updateSetLoad" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" data-exercise-id="${utils.esc(exId)}" data-set-idx="${i}"`}>
                            </div>
                            <div class="flex justify-center gap-s">
                                <button class="icon-btn check-btn ${isDone ? 'done' : ''}" aria-label="${locked ? 'Ver serie' : (isDone ? 'Editar serie completada' : 'Completar serie')} ${i + 1}" aria-pressed="${isDone}"
                                    data-action="openSetModal" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" data-exercise-id="${utils.esc(exId)}" data-set-idx="${i}">
                                    ${isDone ? '✔' : '○'}
                                </button>
                            </div>
                        </div>`;
                    }).join('')}
                    ${!locked ? `
                    <div class="flex gap-s mt-m">
                        <button class="ghost w-full" data-action="addSet" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" data-exercise-id="${utils.esc(exId)}">+ Set Extra</button>
                        <button class="secondary w-full" data-action="useLastValidSet" data-week-id="${utils.esc(wId)}" data-session-id="${utils.esc(sId)}" data-exercise-id="${utils.esc(exId)}">⤓ Último válido</button>
                    </div>` : ''}
                </div>
                ${!locked ? `
                <div class="flex gap-s mb-m">
                    <button type="button" class="ghost small" data-action="editExercise">${unassigned ? 'Asignar máquina' : '✎ Editar y plan'}</button>
                    <button type="button" class="danger small" data-action="deleteExercise">🗑 Eliminar</button>
                </div>` : ''}

                ${!locked && nextEx ? `
                    <button class="primary w-full mt-m" data-action="openExercise" data-exercise-id="${utils.esc(nextEx.exercise_id)}">
                        Siguiente: ${utils.esc(nextEx.name)} →
                    </button>
                ` : ''}
                ${!locked && !nextEx ? `
                    <button class="secondary w-full mt-m" data-action="openSession" data-session-id="${utils.esc(sId)}">
                        ← Volver a Sesión
                    </button>
                ` : ''}
            </div>
        `;
        if (!locked) {
            bindDifferences(ui.app.querySelector?.('#series16'),references,ex);
            bindQuick(ui,getDb(),session,ex,planArr,wId);
            ui.startSessionChrono(session.session_completion.started_at);
        }
        if (!locked) bindGym(ui,getDb(),ex,async machine_key=>{
            const updated=await logic.editExercise(wId,sId,exId,{machine_key,quickSwitch:true});
            const {actions}=await import('./actions.js');
            await actions.openExercise(updated);
        });
        ui.bindTimerBar();
    },
    renderAnalytics: async () => {
        const { getDb, getState } = await getUiDeps();
        const db = getDb();
        const state = getState();
        const variants = analytics.getVariants(db);
        const selected = variants.find(v => v.exercise_key === state.analyticsExerciseKey)?.exercise_key || variants[0]?.exercise_key || null;
        const activeSeason = Object.values(db.seasons || {}).find(season => !season.end_date);
        const period = analytics.effectivePeriod(state.analyticsPeriod, db.seasons);
        const display = (value, suffix = '') => value === null || value === undefined ? '—' : `${value}${suffix}`;
        // [AUD26-1/S-2] La confianza se muestra en español (el modelo conserva
        // las claves en inglés porque son dato, no etiqueta).
        const confidenceLabel = (value) => ({ high: 'Alta', low: 'Baja', informational: 'Informativa' })[value] || '—';
        const selectedVariant = variants.find(item => item.exercise_key === selected) || null;
        const variantLabel = selectedVariant
            ? `${selectedVariant.display_name}${selectedVariant.equipment_name && selectedVariant.equipment_name !== 'General' ? ` · ${selectedVariant.equipment_name}` : ''}`
            : 'Global';
        const adherenceDetail = (metrics) => {
            if (metrics.planned_sessions > 0) return `${metrics.completed_planned_sessions ?? metrics.completed_sessions}/${metrics.planned_sessions} planificadas`;
            if (metrics.unplanned_completed_sessions > 0) return `${metrics.unplanned_completed_sessions} no planificadas`;
            return 'Sin sesiones planificadas';
        };
        const periods = [['active_season', 'Temporada', !activeSeason], ['last_7_days', '7 días'], ['last_30_days', '30 días'], ['last_3_months', '3 meses'], ['last_6_months', '6 meses'], ['last_year', '1 año'], ['all_time', 'Toda la vida'], ...Object.values(db.seasons || {}).filter(season => season.end_date).sort((a, b) => b.start_date.localeCompare(a.start_date)).map(season => [`season:${season.season_id}`, season.name])];
        const selectedSeasonId = period.startsWith('season:') ? period.slice(7) : period === 'active_season' ? activeSeason?.season_id : null;
        const bounds = analytics.periodBounds(period, db.seasons);
        const bundleKey = `${bounds.end}|${period}|${selected ?? ''}`;
        const modifiedAt = db?.modified_at || '';
        let bundle = analyticsCache.db === db && analyticsCache.modifiedAt === modifiedAt && analyticsCache.key === bundleKey
            ? analyticsCache.value
            : null;
        if (!bundle) {
            const prior = previousBounds(bounds);
            const metrics = analytics.summarize(db, selected, bounds);
            const seasonReport = selectedSeasonId ? (await import('./seasons.js')).seasons.summary(db, selectedSeasonId) : null;
            bundle = {
                metrics,
                previous: prior ? analytics.summarize(db, selected, prior).tonnage : null,
                performance: analytics.movingTrend(metrics.exposures),
                weekly: analytics.weeklyLoad(db, selected, bounds),
                intensity: analytics.intensityDistribution(db, selected, bounds),
                comparable: analytics.comparableRir(db, selected, bounds),
                seasonReport
            };
            analyticsCache = { db, modifiedAt, key: bundleKey, value: bundle };
        }
        const { metrics, performance, weekly, intensity, comparable, seasonReport } = bundle;
        const delta = bundle.previous && metrics.registered_sets ? Math.round((metrics.tonnage / bundle.previous - 1) * 100) : null;
        const maxLoad = Math.max(...weekly.map(item => item.tonnage), 1);
        ui.app.innerHTML = `
            <header><button type="button" class="ghost" data-action="goHome">← Inicio</button><h3>Mi progreso</h3><button type="button" class="icon-btn ghost" data-action="toggleTheme" aria-label="Cambiar tema">${ui.getThemeIcon()}</button></header>
            <main class="container analytics-view">
                ${progressNav('analytics')}
                ${activityHtml(db,selected)}
                ${progressReview(db,selected)}
                <div class="quick-periods">${periods.filter(([id]) => ['last_7_days', 'last_30_days', 'last_3_months', 'last_year'].includes(id)).map(([id, label]) => `<button class="small" data-action="quickPeriod" data-period="${id}" aria-pressed="${period === id}">${label}</button>`).join('')}</div>
                <label class="text-small text-muted">Periodo<select data-change-action="selectAnalyticsPeriod">${periods.map(([id, label, disabled]) => `<option value="${utils.esc(id)}" ${disabled ? 'disabled' : ''} ${id === period && !disabled ? 'selected' : ''}>${utils.esc(label)}${disabled ? ' (crea una temporada)' : ''}</option>`).join('')}</select></label>
                <label class="text-small text-muted">Variante<select data-change-action="selectAnalyticsVariant">${variants.length ? variants.map(item => `<option value="${utils.esc(item.exercise_key)}" ${item.exercise_key === selected ? 'selected' : ''}>${utils.esc(item.display_name)}${item.equipment_name !== 'General' ? ` (${utils.esc(item.equipment_name)})` : ''}</option>`).join('') : '<option>Sin series completadas</option>'}</select></label>
                <h2 class="mt-m">Análisis de Esfuerzo</h2>
                <section class="analytics-grid" aria-label="Resumen del periodo">
                    <article class="card"><span class="text-small text-muted">e1RM de referencia</span><strong>${display(metrics.reference_e1rm, ' kg')}</strong><small>${metrics.reference_e1rm === null ? 'Sin series con RIR en el periodo' : `${utils.esc(variantLabel)} · ${confidenceQualityLabel(metrics.reference_confidence)}`}</small></article>
                    <article class="card"><span class="text-small text-muted">Cambio de fuerza</span><strong>${performance.length === 1 ? 'Primera medición' : display(metrics.change, ' kg')}</strong><small>${utils.esc(variantLabel)}</small></article>
                    <article class="card"><span class="text-small text-muted">Tonelaje</span><strong>${display(metrics.tonnage, ' kg')}</strong><small>${delta !== null ? (delta > 0 ? '+' : '') + delta + ' % frente al periodo anterior' : 'Repeticiones × carga'}</small></article>
                    <article class="card"><span class="text-small text-muted">Series duras / RIR medio</span><strong>${metrics.hard_sets} / ${display(metrics.average_rir)}</strong></article>
                    <article class="card"><span class="text-small text-muted">Adherencia al plan · global</span><strong>${display(metrics.adherence, '%')}</strong><small>${utils.esc(adherenceDetail(metrics))}</small></article>
                </section>
                ${selected ? goalHtml(selected, analytics.getExerciseHistory(selected)) : ''}
                <section class="card"><h3>Rendimiento</h3>${chartHtml(metrics, performance)}${performance.length ? `<details><summary>Detalle de fuerza estimada</summary><div class="table-scroll"><table class="progress-table"><thead><tr><th>Fecha</th><th>Serie</th><th>e1RM</th><th>Tendencia</th></tr></thead><tbody>${performance.map(item => `<tr><td>${utils.esc(item.date)}</td><td>${item.load} × ${item.reps} @${item.rir}</td><td>${item.adjusted_e1rm} kg</td><td>${item.consolidated ? `${item.trend} kg` : 'En formación'}</td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>
                <details class="card"><summary>Cómo leer los datos</summary><p>El e1RM estima el peso máximo para una repetición. El RIR indica cuántas repeticiones quedaban en reserva. Las series duras tienen un RIR de 0 a 3. El cambio compara la primera y la última estimación del periodo.</p></details>
                <section class="card"><h3>Volumen semanal</h3>${weekly.length ? `<div class="bar-chart" role="img" aria-label="Tonelaje y series duras por semana">${weekly.map(item => `<div><div class="bar" style="height:${item.tonnage ? Math.max(3, item.tonnage / maxLoad * 100) : 0}px"></div><small>${utils.esc(item.week.slice(5))}</small></div>`).join('')}</div><div class="table-scroll"><table class="progress-table"><thead><tr><th>Semana</th><th>Tonelaje</th><th>Series duras</th><th>Reps</th></tr></thead><tbody>${weekly.map(item => `<tr><td>${utils.esc(item.week)}</td><td>${item.tonnage} kg</td><td>${item.hard_sets}</td><td>${item.reps}</td></tr>`).join('')}</tbody></table></div>` : '<p class="text-muted">No hay volumen registrado en este periodo.</p>'}<p class="text-small text-muted">Las semanas sin carga conservan su espacio y se muestran con cero.</p></section>
                <section class="card"><h3>Distribución de intensidad</h3><p class="text-small text-muted">${utils.esc(variantLabel)} · referencia: último e1RM calculable estrictamente anterior a cada sesión</p>${intensity.some(item => item.reps) ? `<ul class="metric-list">${intensity.map(item => `<li>${item.label}: <strong>${item.reps} reps</strong></li>`).join('')}</ul>` : '<p class="text-muted">No hay e1RM de referencia suficiente para clasificar intensidad.</p>'}</section>
                <section class="card"><h3>RIR a carga comparable</h3>${comparable ? `<p>${comparable.load} kg: RIR medio <strong>${comparable.average_rir}</strong> (${comparable.observations.length} series exactas)</p>` : '<p class="text-muted">Aún no hay suficientes series comparables.</p>'}</section>
                <section class="card"><div class="analytics-season-toolbar"><strong>${activeSeason ? utils.esc(activeSeason.name) : 'Sin temporada activa'}</strong><div class="analytics-season-actions"><button type="button" class="secondary small" data-action="createSeason">${activeSeason ? 'Nueva' : 'Crear'} temporada</button>${activeSeason ? '<button type="button" class="ghost small" data-action="closeActiveSeason">Cerrar</button>' : ''}<button type="button" class="ghost small" data-action="manageSeasons">Gestionar</button></div></div>${activeSeason ? `<button type="button" class="ghost small mt-m" data-action="exportSeasonJSON" data-season-id="${utils.esc(activeSeason.season_id)}">Exportar resumen</button>` : ''}</section>
                ${seasonReport ? `<section class="card"><h3>Comparativa de temporada</h3><p class="text-small text-muted">${utils.esc(seasonReport.season.objective)} · ${utils.esc(seasonReport.season.start_date)} a ${utils.esc(seasonReport.season.end_date || 'hoy')}</p>${seasonReport.exercises.length ? `<ul class="metric-list">${seasonReport.exercises.map(item => `<li><span>${utils.esc(variants.find(v => v.exercise_key === item.exercise_key)?.display_name || item.exercise_key)}</span><span>${display(item.metrics.best_e1rm, ' kg')} ${Number.isFinite(item.previous?.best_e1rm) ? `· ${utils.esc(db.seasons[item.previous.season_id]?.name || 'Anterior')} ${item.previous.best_e1rm} kg` : ''}</span></li>`).join('')}</ul>` : '<p class="text-muted">Esta temporada no tiene variantes prioritarias.</p>'}</section>` : ''}
                <section class="card"><h3>Histórico del periodo</h3>${metrics.observations.length ? (() => {
                    const obsPage = state.analyticsObsPage || 0;
                    const visibleObs = metrics.observations.slice(0, (obsPage + 1) * PAGE_SIZE);
                    const obsRemaining = metrics.observations.length - visibleObs.length;
                    return `<div class="table-scroll"><table class="progress-table"><thead><tr><th>Fecha</th><th>Carga</th><th>RIR</th><th>e1RM ajustado</th><th>e1RM bruto</th><th>Confianza</th></tr></thead><tbody>${visibleObs.map(item => `<tr><td>${utils.esc(item.date)}</td><td>${item.load} × ${item.reps}</td><td>${item.rir_is_open_ended ? '4+' : item.rir ?? '—'}</td><td>${display(item.adjusted_e1rm, ' kg')}</td><td>${display(item.raw_e1rm, ' kg')}</td><td>${confidenceLabel(item.confidence)}</td></tr>`).join('')}</tbody></table></div>${obsRemaining > 0 ? `<button type="button" class="secondary w-full mt-m" data-action="loadMoreObservations">Ver más (${obsRemaining} restantes)</button>` : ''}`;
                })() : '<p class="text-muted">No hay series completadas para este periodo.</p>'}</section>
            </main>`;
        bindActivity(ui,db);
    },
    renderHistory: async () => {
        const { getState } = await getUiDeps();
        const state = getState();
        const allExercises = analytics.getAllExercises();
        // [C.4] Mismo criterio que en Planes: filtrar antes de paginar.
        const query = String(state.historyQuery || '').trim().toLowerCase();
        const exercises = query
            ? allExercises.filter(v => ui.exerciseSearchText(v).includes(query))
            : allExercises;
        const page = state.historyPage || 0;
        const visible = exercises.slice(0, (page + 1) * PAGE_SIZE);
        const remaining = exercises.length - visible.length;
        ui.app.innerHTML = `
            <header>
                <button type="button" class="ghost" data-action="goHome">← Volver</button>
                <h3>Mi progreso</h3>
                <button type="button" class="icon-btn ghost" data-action="toggleTheme" aria-label="Cambiar tema">${ui.getThemeIcon()}</button>
            </header>
            <div class="container">
                ${progressNav('history')}
                <div class="flex justify-between align-center mb-m">
                    <h2 class="mb-m">Historial</h2>
                    <button type="button" class="secondary small" data-action="exportAllRMs">📥 Exportar Todo</button>
                </div>
                ${allExercises.length > PAGE_SIZE ? `<input type="search" class="list-search" placeholder="Buscar ejercicio..." data-input-action="filterHistory" aria-label="Buscar ejercicio" value="${utils.esc(state.historyQuery || '')}" style="width:100%; margin-bottom:12px;">` : ''}
                ${exercises.length === 0 ? (query
                    ? `<div class="card text-center text-muted">Ningún ejercicio coincide con «${utils.esc(state.historyQuery)}».</div>`
                    : `<div class="card text-center text-muted">
                        No hay datos de ejercicios completados.
                    </div>`) : ''}
                ${visible.map(variant => {
                    const card = analytics.getExerciseCardSummary(variant.exercise_key);
                    const best1RM = card.best1RM;
                    const lastSession = card.last;
                    const historyLength = card.count;
                    return `
                        <div class="card" data-action="openExerciseHistory" data-ex-key="${utils.esc(variant.exercise_key)}" role="button" tabindex="0">
                            <div class="flex justify-between align-center mb-m">
                                <h3>${utils.esc(variant.display_name)}${variant.equipment_name !== 'General' ? ` (${utils.esc(variant.equipment_name)})` : ''}</h3>
                                ${best1RM ? `<span class="rm-badge">${utils.esc(best1RM)} kg</span>` : ''}
                            </div>
                            <div class="text-small text-muted">
                                ${lastSession ? `Último: ${utils.formatDate(lastSession.date)} - ${utils.esc(lastSession.load)}kg × ${utils.esc(lastSession.reps)}` : 'Sin datos'}
                            </div>
                            <div class="text-small text-muted mt-m">
                                ${historyLength} ${historyLength === 1 ? 'serie' : 'series'} registradas
                            </div>
                        </div>
                    `;
                }).join('')}
                ${remaining > 0 ? `<button type="button" class="secondary w-full mt-m" data-action="loadMoreHistory">Ver más (${remaining} restantes)</button>` : ''}
            </div>
        `;
    },
    renderExerciseHistory: async () => {
        const { getState } = await getUiDeps();
        const state = getState();
        const exName = state.historyExercise;
        const variant = analytics.getVariants().find(item => item.exercise_key === exName);
        const records = analytics.get1RMRecords(exName);
        const recordsPage = state.recordsPage || 0;
        const visibleRecords = records.slice(0, (recordsPage + 1) * PAGE_SIZE);
        const recordsRemaining = records.length - visibleRecords.length;
        const monthlySummary = analytics.get1RMMonthlySummary(exName);
        const recentSets = analytics.getRecentSets(exName, 30);
        const best1RM = analytics.getBest1RM(exName);

        ui.app.innerHTML = `
            <header>
                <button type="button" class="ghost" data-action="openHistory">← Historial</button>
                <h3>Progreso</h3>
                <button type="button" class="icon-btn ghost" data-action="toggleTheme" aria-label="Cambiar tema">${ui.getThemeIcon()}</button>
            </header>
            <div class="container">
                <div class="card">
                    <h2 class="mb-m">${utils.esc(variant ? `${variant.display_name} (${variant.equipment_name})` : exName)}</h2>
                    ${best1RM ? `
                        <div class="flex justify-between align-center mb-m">
                            <span class="text-small text-muted">Mejor 1RM Estimado</span>
                            <span class="rm-badge" style="font-size: 1.1rem;">${utils.esc(best1RM)} kg</span>
                        </div>
                    ` : ''}
                </div>
                
                <details class="mb-m" open>
                    <summary>📈 Evolución de 1RM (Récords)</summary>
                    <div class="card mt-m">
                        ${records.length === 0 ? '<p class="text-small text-muted text-center">Sin récords aún</p>' : ''}
                        ${visibleRecords.map((r, idx) => `
                            <div class="flex justify-between align-center" style="padding: 12px 0; ${idx < visibleRecords.length - 1 ? 'border-bottom: 1px solid var(--border);' : ''}">
                                <div>
                                    <div class="font-bold">${utils.esc(r.value)} kg</div>
                                    <div class="text-small text-muted">${utils.formatDate(r.date)} · ${confidenceQualityLabel(r.confidence)}</div>
                                </div>
                                <div class="text-small">
                                    ${utils.esc(r.load)}kg × ${utils.esc(r.reps)}
                                    ${r.improvement > 0 ? `<span style="color: var(--accent)"> (+${utils.esc(r.improvement.toFixed(1))})</span>` : ''}
                                </div>
                            </div>
                        `).join('')}
                        ${recordsRemaining > 0 ? `<button type="button" class="secondary w-full mt-m" data-action="loadMoreRecords">Ver más (${recordsRemaining} restantes)</button>` : ''}
                    </div>
                </details>
                
                <details class="mb-m">
                    <summary>📅 Resumen Mensual (Mejor 1RM)</summary>
                    <div class="card mt-m">
                        ${monthlySummary.length === 0 ? '<p class="text-small text-muted text-center">Sin datos mensuales</p>' : ''}
                        ${monthlySummary.map((m, idx) => `
                            <div class="flex justify-between align-center" style="padding: 12px 0; ${idx < monthlySummary.length - 1 ? 'border-bottom: 1px solid var(--border);' : ''}">
                                <div>
                                    <div class="font-bold">${utils.formatMonth(m.month)}</div>
                                    <div class="text-small text-muted">${utils.formatDate(m.date)} · ${confidenceQualityLabel(m.confidence)}</div>
                                </div>
                                <div class="text-small">
                                    <span class="rm-badge">${utils.esc(m.value)} kg</span>
                                    <div class="text-muted">${utils.esc(m.load)}kg × ${utils.esc(m.reps)}</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </details>

                <details class="mb-m" open>
                    <summary>🗓️ Sets Recientes (último mes)</summary>
                    <div class="card mt-m">
                        ${recentSets.length === 0 ? '<p class="text-small text-muted text-center">Sin series de este ejercicio en los últimos 30 días.</p>' : `<div class="table-scroll"><table class="progress-table">
                            <thead>
                                <tr>
                                    <th>Fecha</th>
                                    <th>Ejercicio</th>
                                    <th>Set</th>
                                    <th>Reps</th>
                                    <th>Kg</th>
                                    <th>e1RM bruto</th>
                                    <th>e1RM ajustado</th>
                                    <th>RIR</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${recentSets.map(h => `
                                    <tr>
                                        <td class="text-small">${utils.formatDate(h.date)}</td>
                                        <td class="text-small">${utils.esc(`${h.display_name || h.exercise_key} · ${h.equipment_name || 'General'}`)}</td>
                                        <td>${Number.isInteger(h.set_index) ? h.set_index + 1 : '—'}</td>
                                        <td><strong>${utils.esc(h.reps)}</strong></td>
                                        <td><strong>${utils.esc(h.load)}</strong></td>
                                        <td class="text-small text-muted">${utils.esc(h.estimated1RM || '-')}</td>
                                        <td class="text-small text-muted">${utils.esc(h.adjusted1RM || '-')}</td>
                                        <td class="text-small">${h.rir !== null ? utils.esc(h.rir_is_open_ended ? '4+' : h.rir === 4 ? '4 (histórico)' : h.rir) : '-'}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table></div>`}
                    </div>
                </details>

                <div class="card">
                    <h3 class="mb-m">Exportar Histórico Completo</h3>
                    <div class="export-row">
                        <button class="secondary" data-action="exportExerciseCSV" data-ex-key="${utils.esc(exName)}">
                            📊 CSV
                        </button>
                        <button class="secondary" data-action="exportExerciseJSON" data-ex-key="${utils.esc(exName)}">
                            📄 JSON
                        </button>
                    </div>
                </div>
            </div>
        `;
    },
    renderModal: async () => {
        const { getState } = await getUiDeps();
        const state = getState();
        const { actions } = await import('./actions.js');
        if (state.modal === 'confirm' && state.dialog) {
            ui.app.innerHTML = ui.renderConfirmDialog(state.dialog);
            return;
        }
        if (state.modal === 'form' && state.form) {
            ui.app.innerHTML = ui.renderFormDialog(state.form);
            const machine = document.getElementById('form_machine_key');
            if (machine && typeof window !== 'undefined') {
                const { getDb } = await getUiDeps();
                catalogPicker(machine,'Elegir máquina',machineDetails(entries(getDb().catalogs,'machines')));
            }
            document.getElementById(`form_${state.form.fields[0]?.name}`)?.focus();
            return;
        }
        if (state.modal === 'import_session_preview' && state.importSessionPreview) {
            const preview = state.importSessionPreview;
            const { getDb } = await getUiDeps();
            const db = getDb();
            const weeks = Object.values(db.weeks || {}).sort((a, b) => (Number(a.week?.week_number) || 0) - (Number(b.week?.week_number) || 0));
            const targetWeek = preview.targetWeekId === '__new__' ? null : db.weeks?.[preview.targetWeekId];
            const collision = targetWeek?.sessions?.find(s => s.session_id === preview.session.session_id);
            const sourceId = preview.sourceWeek?.week_id || null;
            const sourceLabel = preview.sourceWeek
                ? `#${utils.esc(preview.sourceWeek.week_number || '?')} (${utils.esc(String(preview.sourceWeek.week_id).slice(0, 8))}…)`
                : 'Sin origen declarado';
            const targetIsSource = Boolean(sourceId && preview.targetWeekId === sourceId);
            const session = preview.session;
            ui.app.innerHTML = `
                <div class="modal-overlay" data-action="closeModalOnOverlay">
                    <div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="session-preview-title">
                        <h3 id="session-preview-title">Importar día</h3>
                        <div class="card mt-m">
                            <div class="flex justify-between mb-s"><span class="text-small text-muted">Día</span><strong>${utils.esc(session.title || session.session_id)}</strong></div>
                            <div class="flex justify-between mb-s"><span class="text-small text-muted">Origen</span><strong>${sourceLabel}</strong></div>
                            <div class="flex justify-between mb-s"><span class="text-small text-muted">Ejercicios</span><strong>${preview.exercises}</strong></div>
                            <div class="flex justify-between"><span class="text-small text-muted">Series</span><strong>${preview.sets}</strong></div>
                        </div>
                        <label class="text-small text-muted display-block">Fecha programada
                            <input type="date" value="${utils.esc(preview.scheduledDate || '')}" data-change-action="updateImportSessionField" data-field="scheduledDate">
                        </label>
                        <label class="text-small text-muted display-block">Destino
                            <select data-change-action="updateImportSessionField" data-field="targetWeekId">
                                <option value="__new__" ${preview.targetWeekId === '__new__' ? 'selected' : ''}>➕ Nueva semana</option>
                                ${weeks.map(w => `<option value="${utils.esc(w.week.week_id)}" ${preview.targetWeekId === w.week.week_id ? 'selected' : ''}>#${utils.esc(w.week.week_number)} · ${utils.esc(w.week.source || 'Semana')}</option>`).join('')}
                            </select>
                        </label>
                        ${collision ? `
                            <label class="text-small text-muted display-block">Colisión de ID
                                <select data-change-action="updateImportSessionField" data-field="mode">
                                    <option value="copy" ${preview.mode !== 'replace' ? 'selected' : ''}>Crear copia con ID nuevo</option>
                                    <option value="replace" ${preview.mode === 'replace' ? 'selected' : ''}>Reemplazar la sesión existente</option>
                                </select>
                            </label>
                            <p class="text-small text-muted">Ya existe una sesión con ese ID en el destino. La copia es la opción segura; reemplazar requiere confirmación explícita.</p>
                        ` : '<p class="text-small text-muted">Se añadirá como sesión nueva en el destino.</p>'}
                        ${targetIsSource ? '<p class="text-small" style="color: var(--warning, #f59e0b);">⚠️ Has elegido la semana de origen como destino. Solo se modificará porque lo has seleccionado explícitamente.</p>' : '<p class="text-small text-muted">La semana de origen no se modificará salvo que la elijas como destino.</p>'}
                        ${(session.exercises || []).length ? `<details class="mt-m"><summary class="text-small">Ver ejercicios</summary><ul class="metric-list">${session.exercises.map(ex => `<li>${utils.esc(ex.name)} · ${utils.esc(ex.equipment_csv_name || ex.machine_name || 'Sin máquina')} · ${utils.esc((ex.execution?.sets?.length || ex.baseline?.set_plan?.length || Number(ex.baseline?.planned_sets) || 0))} series</li>`).join('')}</ul></details>` : ''}
                        ${preview.warnings?.length ? `<div class="card" style="border-color: var(--warning, #f59e0b);"><strong>⚠️ Avisos</strong><ul class="metric-list">${preview.warnings.map(w => `<li>${utils.esc(w)}</li>`).join('')}</ul></div>` : ''}
                        <div class="flex gap-s mt-m">
                            <button type="button" class="primary w-full" data-action="confirmImportSession">Importar día</button>
                            <button type="button" class="ghost w-full" data-action="discardImport">Cancelar</button>
                        </div>
                    </div>
                </div>`;
            return;
        }
        if (state.modal === 'import_preview' && state.importPreview) {
            const preview = state.importPreview;
            const { getDb } = await getUiDeps();
            const choices = preview.questions?.length ? Object.fromEntries(['exercises','machines'].map(type => [type,entries(getDb().catalogs,type)])) : {};
            ui.app.innerHTML = `
                <div class="modal-overlay" data-action="closeModalOnOverlay">
                    <div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="preview-title">
                        <h3 id="preview-title">Preview de importación</h3>
                        <div class="card mt-m">
                            <div class="flex justify-between mb-s"><span class="text-small text-muted">Semana</span><strong>#${utils.esc(preview.weekNumber)} · ${utils.esc(preview.source)}</strong></div>
                            <div class="flex justify-between mb-s"><span class="text-small text-muted">Sesiones</span><strong>${utils.esc(preview.sessions)}</strong></div>
                            <div class="flex justify-between mb-s"><span class="text-small text-muted">Ejercicios</span><strong>${utils.esc(preview.exercises)}</strong></div>
                            <div class="flex justify-between"><span class="text-small text-muted">Series</span><strong>${utils.esc(preview.sets)}</strong></div>
                        </div>
                        ${preview.sessionDetails?.length
                            ? `<div class="card"><div class="text-small text-muted mb-s">Ejercicios por día:</div>${preview.sessionDetails.map((ses, idx) => `<details ${idx === 0 ? 'open' : ''} class="mb-s"><summary class="text-small"><strong>${utils.esc(ses.title)}</strong> · ${ses.exercises.length} ejercicio(s)</summary><ul class="metric-list">${ses.exercises.map(ex => `<li>${utils.esc(ex.name)} · ${utils.esc(ex.equipment)} · ${utils.esc(ex.summary)}</li>`).join('')}</ul></details>`).join('')}</div>`
                            : (preview.sessionTitles?.length ? `<div class="card"><div class="text-small text-muted mb-s">Días:</div><ul class="metric-list">${preview.sessionTitles.map(t => `<li>${utils.esc(t)}</li>`).join('')}</ul></div>` : '')}
                        ${preview.warnings?.length ? `<div class="card" style="border-color: var(--warning, #f59e0b);"><strong>⚠️ Avisos</strong><ul class="metric-list">${preview.warnings.map(w => `<li>${utils.esc(w)}</li>`).join('')}</ul></div>` : ''}
                        ${preview.questions?.length ? `<section class="card library"><h3>Revisar biblioteca</h3>
                            <p>Referencias nuevas o ambiguas. Cada elección se aplica a todas sus apariciones.</p>
                            ${preview.questions.map((q,i)=>`<div><label>${q.type==='exercises'?'Ejercicio':'Máquina'} · ${utils.esc(q.name)} (${q.count})
                                <select data-change-action="libraryChoice" data-index="${i}"><option value="">Dejar pendiente</option>
                                <option value="new" ${preview.decisions[q.token]==='new'?'selected':''}>Añadir a mi biblioteca</option>
                                ${choices[q.type].map(r=>`<option value="${utils.esc(r.id)}" ${preview.decisions[q.token]===r.id?'selected':''}>${utils.esc(r.label || r.name)}</option>`).join('')}</select></label>
                                <label class="lib-check"><input type="checkbox" data-index="${i}" data-change-action="rememberChoice" ${preview.remember?.[q.token]?'checked':''}>Recordar como alias si el nombre es nuevo</label></div>`).join('')}</section>` : ''}
                        ${preview.schedule ? `<div class="card mt-m">
                            <div class="flex justify-between align-center mb-s"><strong>Agenda</strong><span class="text-small text-muted">${utils.esc(preview.schedule.preservedCount)} fechas existentes se conservan</span></div>
                            <label class="flex align-center gap-s text-small"><input type="checkbox" ${preview.schedule.enabled ? 'checked' : ''} data-change-action="updateImportScheduleField" data-field="enabled"> Programar automáticamente</label>
                            ${preview.schedule.enabled ? `<div class="flex gap-s mt-s">
                                <label class="text-small text-muted w-full">Inicio<input type="date" value="${utils.esc(preview.schedule.startDate)}" data-change-action="updateImportScheduleField" data-field="startDate"></label>
                                <label class="text-small text-muted w-full">Cadencia<select data-change-action="updateImportScheduleField" data-field="cadenceDays"><option value="1" ${preview.schedule.cadenceDays === 1 ? 'selected' : ''}>1 día</option><option value="2" ${preview.schedule.cadenceDays === 2 ? 'selected' : ''}>2 días</option><option value="3" ${preview.schedule.cadenceDays === 3 ? 'selected' : ''}>3 días</option></select></label>
                            </div>
                            <ul class="metric-list mt-s">${preview.schedule.rows.map(row => `<li><span>${utils.esc(row.title)}</span><strong>${utils.esc(row.date || 'Sin fecha')}${row.preserved ? ' · conservada' : ''}${row.completed ? ' · completada' : ''}</strong></li>`).join('')}</ul>
                            <p class="text-small text-muted">${utils.esc(preview.schedule.assignedCount)} fechas se rellenarán al confirmar. Las existentes no se mueven.</p>` : '<p class="text-small text-muted">No se asignarán fechas automáticamente.</p>'}
                        </div>` : ''}
                        <div class="flex gap-s mt-m">
                            <button type="button" class="primary w-full" data-action="confirmImportPreview">Importar</button>
                            <button type="button" class="ghost w-full" data-action="discardImport">Cancelar</button>
                        </div>
                    </div>
                </div>`;
            ui.app.querySelectorAll?.('select[data-change-action="libraryChoice"]').forEach(select=>{
                const q = preview.questions[Number(select.dataset.index)];
                const equipment = q.type === 'machines';
                const suggested=suggestions(choices[q.type],q.name);
                const options=Array.from(select.options);
                for (const id of suggested.reverse()) {
                    const option=options.find(o=>o.value===id);
                    if (option) select.insertBefore(option,select.options[2]);
                }
                const describe=equipment ? machineDetails(choices.machines) : id=>({detail:id && id!=='new' ? id : ''});
                catalogPicker(select, equipment ? 'Vincular máquina' : 'Vincular ejercicio',id=>{
                    const info=describe(id);
                    if (suggested.includes(id)) info.detail='Sugerencia · '+info.detail;
                    return info;
                });
            });
            return;
        }
        if (state.modal === 'season_form') {
            const { getDb } = await getUiDeps();
            const variants = analytics.getVariants(getDb());
            const now = new Date();
            const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            ui.app.innerHTML = `<div class="modal-overlay"><form class="modal-content" role="dialog" aria-modal="true" aria-labelledby="season_form_title" data-submit-action="submitSeasonForm"><h3 id="season_form_title">Crear temporada</h3><label>Nombre<input id="season_name" required maxlength="80"></label><label>Inicio<input id="season_start" type="date" value="${today}" required></label><label>Objetivo<select id="season_objective"><option value="strength">Fuerza</option><option value="hypertrophy">Hipertrofia</option><option value="maintenance">Mantenimiento</option><option value="return">Vuelta</option></select></label><fieldset><legend>Variantes prioritarias</legend><input type="search" id="season_priority_search" placeholder="Buscar ejercicio..." data-input-action="filterSeasonPriorities" style="width:100%; margin-bottom:8px;" aria-label="Buscar ejercicio prioritario">${variants.map(item => `<label><input type="checkbox" name="season_priority" value="${utils.esc(item.exercise_key)}"> ${utils.esc(item.display_name)} (${utils.esc(item.equipment_name)})</label>`).join('')}</fieldset><label>Notas<textarea id="season_notes" maxlength="500"></textarea></label><div class="flex gap-s"><button class="primary" type="submit">Crear y activar</button><button class="ghost" type="button" data-action="closeModal">Cancelar</button></div></form></div>`;
            document.getElementById('season_name')?.focus();
            return;
        }
        if (state.modal === 'season_confirm') {
            const prepared = state.seasonPrepared;
            ui.app.innerHTML = `<div class="modal-overlay"><div class="modal-content" role="dialog" aria-modal="true"><h3>Confirmar cierre</h3><p>Se cerrará ${utils.esc(prepared.activeSeason.name)} el ${utils.esc(prepared.proposedCloseDate)} antes de crear ${utils.esc(prepared.season.name)}.</p><div class="flex gap-s"><button type="button" class="primary" data-action="confirmSeasonCreate">Confirmar</button><button type="button" class="ghost" data-action="closeModal">Cancelar</button></div></div></div>`;
            return;
        }
        if (state.modal === 'season_manage') {
            const { getDb } = await getUiDeps();
            const { seasons } = await import('./seasons.js');
            const list = seasons.list(getDb());
            ui.app.innerHTML = `<div class="modal-overlay"><div class="modal-content" role="dialog" aria-modal="true"><h3>Gestionar temporadas</h3>${list.map(season => `<article class="card"><strong>${utils.esc(season.name)}</strong><p class="text-small">${utils.esc(season.start_date)}${season.end_date ? ` – ${utils.esc(season.end_date)}` : ' · activa'}</p><button type="button" class="secondary" data-action="exportSeasonJSON" data-season-id="${utils.esc(season.season_id)}">Exportar</button><button type="button" class="danger" data-action="deleteSeasonFromManage" data-season-id="${utils.esc(season.season_id)}">Borrar metadatos</button></article>`).join('') || '<p>Sin temporadas.</p>'}<button type="button" class="ghost" data-action="closeModal">Cerrar</button></div></div>`;
            return;
        }
        const { backup } = await import('./backup.js');

        if (state.modal === 'help') {
            const { LLM_PROMPT_TEMPLATE } = await import('./config.js');
            ui.app.innerHTML = `
                <div class="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="help-title">
                    <div class="modal-content">
                        <h2 id="help-title" style="margin-bottom: 12px;">¿Cómo usar Strength Tracker?</h2>
                        <div class="flex-col gap-m">
                            <p><strong>📝 Mis Planes</strong> — Gestiona y consulta tus semanas de entrenamiento o crea una nueva.</p>
                            <p><strong>📊 Historial</strong> — Consulta tu progreso y los récords de 1RM estimados.</p>
                            <p><strong>📈 Análisis</strong> — Métricas de volumen, esfuerzo (RIR) y carga total.</p>
                            <p><strong>Mapa muscular</strong> · Abre Mi progreso y toca la silueta para consultar el historial del grupo elegido.</p>
                            <p><strong>Registro rápido</strong> · Guarda el objetivo en un toque. Para ajustar el peso o el RIR, abre el círculo de la serie.</p>
                            <p><strong>Backups</strong> · En Android puedes vincular dos dispositivos. Crea un archivo distinto en cada uno y selecciona el del otro en la misma carpeta privada de Drive. Comprueba el estado del proveedor y conserva copias independientes.</p>
                            <p><strong>📥 Importar</strong> — Carga rutinas generadas manualmente o por Inteligencia Artificial.</p>
                        </div>

                        <div class="card mt-m" style="border: 1.5px solid var(--accent); background: var(--bg-input);">
                            <div class="flex justify-between align-center mb-s">
                                <h3 style="font-size: 1.05rem;">🤖 Crear Rutinas con IA</h3>
                                <span class="badge completed">Prompt LLM</span>
                            </div>
                            <p class="text-small text-muted mb-m">
                                Pídele a ChatGPT, Claude o Gemini que diseñe tu semana en el formato exacto de Strength Tracker.
                            </p>
                            <button type="button" class="primary w-full" data-action="copyLLMPrompt">
                                📋 Copiar Prompt y Plantilla para IA
                            </button>
                            
                            <details class="mt-m">
                                <summary class="text-small font-bold" style="cursor: pointer; padding: 6px 0;">Ver estructura JSON</summary>
                                <pre class="text-small mono" style="background: var(--bg-card); padding: 12px; border-radius: 8px; overflow-x: auto; max-height: 200px; border: 1px solid var(--border); margin-top: 8px; font-size: 0.78rem; line-height: 1.4;">${utils.esc(LLM_PROMPT_TEMPLATE)}</pre>
                            </details>
                        </div>

                        <p class="text-small text-muted mt-s">Tus datos se guardan 100% localmente en este dispositivo.</p>
                        <button type="button" class="secondary w-full mt-m" data-action="closeModal" aria-label="Cerrar ayuda">Entendido</button>
                    </div>
                </div>
            `;
            return;
        }

        if (state.modal === 'import') {
            ui.app.innerHTML = `
                <div class="modal-overlay">
                    <div class="modal-content">
                        <h3>Importar Plan JSON</h3>
                        <p class="text-small mb-m">Elige cómo cargar tu rutina semanal:</p>
                        
                        <div class="card mb-m" style="background: var(--bg-input); padding: 12px 14px; border: 1px solid var(--border);">
                            <div class="flex justify-between align-center">
                                <span class="text-small font-bold">🤖 ¿Usas ChatGPT o Claude?</span>
                                <button type="button" class="ghost small" data-action="openHelp" style="padding: 4px 8px; color: var(--accent); font-weight: 700;">Ver Prompt →</button>
                            </div>
                        </div>

                        <button type="button" class="primary w-full mb-m" data-action="pasteFromClipboard">
                            📋 Pegar desde portapapeles
                        </button>
                        <div class="divider">o</div>
                        <div class="file-input-wrapper">
                            <div class="text-small">📂 Seleccionar archivo .json</div>
                            <input type="file" accept=".json,application/json,text/plain" id="fileUpload" data-change-action="handleFileSelect">
                        </div>
                        <div class="divider">o</div>
                        <div class="card mb-s" style="background: var(--accent-light); color: var(--text-main); padding: 10px 12px; font-size: 0.9rem;">
                            👇 <strong>Pega aquí</strong> un plan de semana o un día exportado (mantén pulsado → Pegar, o Ctrl+V / botón del teclado).
                        </div>
                        <textarea id="jsonInput" rows="12" placeholder='Mantén pulsado y elige "Pegar", o usa el atajo del teclado.'></textarea>
                        <div class="flex gap-s mt-m">
                            <button type="button" class="ghost w-full" data-action="closeModal">Cancelar</button>
                            <button type="button" class="primary w-full" data-action="doImport">Importar</button>
                        </div>
                    </div>
                </div>`;
        }
        if (state.modal === 'backups') {
            const backupList = backup.list();
            ui.app.innerHTML = `
                <div class="modal-overlay">
                    <div class="modal-content">
                        <h3>Gestión de Backups</h3>
                        ${syncHtml()}
                        ${recoveryHtml()}
                        <p class="text-small mb-m">Copias locales (hasta 10)</p>
                        ${backupList.length === 0 ? `
                            <div class="card text-center text-muted">
                                No hay backups disponibles.
                            </div>
                        ` : `
                            <button type="button" class="secondary w-full mb-m" data-action="downloadAllBackups">
                                📥 Descargar TODOS los backups
                            </button>
                            <div class="flex-col gap-s mb-m">
                                ${backupList.map(date => `
                                    <div class="card">
                                        <div class="flex justify-between align-center mb-m">
                                            <span class="font-bold">${utils.formatDate(date)} · ${new Date(date).toLocaleTimeString('es-ES')}<br><small>${backupDetails(date)}</small></span>
                                        </div>
                                        <div class="flex gap-s">
                                            <button class="secondary w-full" data-action="restoreBackup" data-timestamp="${utils.esc(date)}">
                                                Restaurar
                                            </button>
                                            <button class="primary w-full" data-action="downloadBackup" data-timestamp="${utils.esc(date)}">
                                                📥 Bajar
                                            </button>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                        <div class="section-header">Restaurar desde archivo</div>
                        <button type="button" class="primary w-full mb-m" data-action="pasteBackupFromClipboard">
                            📋 Pegar backup desde portapapeles
                        </button>
                        <div class="divider">o</div>
                        <div class="file-input-wrapper">
                            <div class="text-small">📂 Seleccionar archivo backup</div>
                            <input type="file" accept="*/*" id="backupFileUpload" data-change-action="handleBackupFileSelect">
                        </div>
                        <div class="divider">o</div>
                        <textarea id="backupJsonInput" rows="4" placeholder='Pegar JSON del backup...'></textarea>
                        <div class="flex-col gap-s mt-m mb-m">
                            <button type="button" class="primary w-full" data-action="restoreFromBackupJSON" data-mode="merge">
                                🔄 Fusionar con Datos Actuales
                                <div class="text-small" style="font-weight:normal; margin-top:2px; opacity:0.9">Compara y resuelve conflictos si los hay.</div>
                            </button>
                            <button type="button" class="danger w-full" data-action="restoreFromBackupJSON" data-mode="replace">
                                ⚠️ Sobrescribir Todo
                                <div class="text-small" style="font-weight:normal; margin-top:2px; opacity:0.9">Borra datos actuales y pone el backup.</div>
                            </button>
                        </div>
                        <button type="button" class="ghost w-full" data-action="closeModal">Cerrar</button>
                    </div>
                </div>`;
        }
        if (state.modal === 'conflict') {
            const conflict = state.conflictQueue[state.currentConflictIndex];
            const totalConflicts = state.conflictQueue.length;
            const currentNum = state.currentConflictIndex + 1;

            if (!conflict) {
                await actions.finishConflictResolution();
                return;
            }

            const localSets = (conflict.local.exercises || []).reduce((acc, e) => acc + (e.execution?.sets?.filter(s => s.reps > 0).length || 0), 0);
            const incomingSets = (conflict.incoming.exercises || []).reduce((acc, e) => acc + (e.execution?.sets?.filter(s => s.reps > 0).length || 0), 0);

            ui.app.innerHTML = `
                <div class="modal-overlay">
                    <div class="modal-content">
                        <div class="flex justify-between align-center mb-m">
                            <h3>⚠️ Conflicto (${currentNum} de ${totalConflicts})</h3>
                            <span class="badge warning">Divergencia</span>
                        </div>
                        <p class="text-small mb-m">
                            Existe información diferente para <strong>Semana ${utils.esc(conflict.weekNumber)} — ${utils.esc(conflict.sessionId)} (${utils.esc(conflict.local.title || 'Sesión')})</strong>:
                        </p>
                        
                        <div class="comparison-box">
                            <div class="flex justify-between align-center mb-m">
                                <strong>🏠 En este dispositivo (Local)</strong>
                                <span class="badge ${conflict.local.session_completion.status}">${utils.esc(statusLabel(conflict.local.session_completion.status))}</span>
                            </div>
                            <div class="text-small text-muted">
                                • Series completadas: <strong>${localSets}</strong><br>
                                • Modificado: ${utils.formatDate(conflict.local.modified_at)}<br>
                                • Notas: ${utils.esc(conflict.local.session_notes || 'Sin notas')}
                            </div>
                        </div>

                        <div class="comparison-box">
                            <div class="flex justify-between align-center mb-m">
                                <strong>📥 Archivo importado</strong>
                                <span class="badge ${conflict.incoming.session_completion.status}">${utils.esc(statusLabel(conflict.incoming.session_completion.status))}</span>
                            </div>
                            <div class="text-small text-muted">
                                • Series completadas: <strong>${incomingSets}</strong><br>
                                • Modificado: ${utils.formatDate(conflict.incoming.modified_at)}<br>
                                • Notas: ${utils.esc(conflict.incoming.session_notes || 'Sin notas')}
                            </div>
                        </div>

                        <p class="text-small font-bold mt-m mb-m">¿Qué versión deseas conservar?</p>
                        <div class="flex-col gap-s mb-m">
                            <button type="button" class="secondary w-full" data-action="resolveConflictChoice" data-choice="local">
                                🏠 Conservar Mi Versión (Local)
                            </button>
                            <button type="button" class="primary w-full" data-action="resolveConflictChoice" data-choice="incoming">
                                📥 Usar Versión Importada
                            </button>
                            <button type="button" class="ghost w-full" data-action="resolveConflictChoice" data-choice="both">
                                ➕ Conservar Ambas (Crear copia con nuevo ID)
                            </button>
                        </div>
                        
                        ${totalConflicts > 1 ? `
                            <div class="divider">aplicar a todos</div>
                            <div class="flex gap-s">
                                <button type="button" class="ghost small w-full" data-action="resolveAllConflicts" data-choice="local">Todas Local</button>
                                <button type="button" class="ghost small w-full" data-action="resolveAllConflicts" data-choice="incoming">Todas Importada</button>
                            </div>
                        ` : ''}
                        <button type="button" class="ghost w-full mt-m" data-action="discardImport">
                            ✖ Descartar importación
                        </button>
                    </div>
                </div>`;
        }
        if (state.modal === 'export_all_rms') {
            const exercises = analytics.getAllExercises();
            const totalExercises = exercises.length;
            ui.app.innerHTML = `
                <div class="modal-overlay">
                    <div class="modal-content">
                        <h3>Exportar Todos los 1RM</h3>
                        <p class="text-small mb-m">${totalExercises} ejercicios encontrados</p>
                        <div class="card">
                            <h3 class="mb-m">Formato</h3>
                            <div class="flex-col gap-s">
                                <button type="button" class="primary w-full" data-action="downloadAll1RMsJSON">
                                    📄 JSON Completo
                                    <div class="text-small" style="font-weight: normal; margin-top: 4px;">
                                        Incluye todos los récords y resumen mensual
                                    </div>
                                </button>
                                <button type="button" class="secondary w-full" data-action="downloadAll1RMsCSV">
                                    📊 CSV Resumen
                                    <div class="text-small" style="font-weight: normal; margin-top: 4px;">
                                        Tabla con mejores marcas por ejercicio
                                    </div>
                                </button>
                            </div>
                        </div>
                        <button type="button" class="ghost w-full mt-m" data-action="closeModal">
                            Cancelar
                        </button>
                    </div>
                </div>`;
        }
    },
    renderSetModal: async () => {
        const { getState } = await getUiDeps();
        const state = getState();
        const { wId, sId, exId, setIndex, currentReps, currentLoad } = state.setModal;
        const ex = await logic.getExercise(wId, sId, exId);
        if (!ex) {
            const { actions } = await import('./actions.js');
            actions.closeSetModal();
            return;
        }
        // [AUD26-1/S-6] 🗑/⧉ salen de la fila de series y viven aquí (U-2):
        // en sesión completada no hay gestión de series, solo consulta.
        const modalSession = await logic.getSession(wId, sId);
        const locked = modalSession?.session_completion?.status === 'completed';
        const set = ex.execution.sets[setIndex] || { reps: null, load: null, rir: null, notes: "" };
        const planArr = logic.getResolvedPlan(ex);
        // [C.5] setIndex puede superar el plan cuando hay series extra.
        const totalSets = Math.max(planArr.length, ex.execution.sets.length);

        const reps = currentReps !== undefined ? currentReps : (set.reps || '');
        const load = currentLoad !== undefined ? currentLoad : (set.load ?? '');

        const selectedRIR = state.selectedRIR;
        const selectedRIRIsOpenEnded = state.selectedRIRIsOpenEnded;
        // [T-14] RIR 4 histórico y RIR 4+ (abierto) son estados distintos:
        // el primero debe marcar un botón propio para no dejar el selector vacío.
        const hasSetRir = set.rir !== null && set.rir !== undefined;
        const isHistorical4 = hasSetRir
            ? set.rir === 4 && !set.rir_is_open_ended
            : selectedRIR === 4 && !selectedRIRIsOpenEnded;
        const isOpen4 = hasSetRir
            ? set.rir === 4 && Boolean(set.rir_is_open_ended)
            : selectedRIR === 4 && selectedRIRIsOpenEnded;

        // [T-33] Contexto para no tener que memorizar el plan ni la serie previa.
        const planSet = set.is_extra ? null : planArr[set.plan_index ?? setIndex] || null;
        const previousSet = setIndex > 0 ? ex.execution.sets[setIndex - 1] : null;
        const exerciseKey = analytics.exerciseKey(ex);
        const { getDb }=await getUiDeps();
        const lastHistory=seriesReferences(getDb(),modalSession,ex,totalSets)[setIndex];
        const best1rm = ex.target_1rm?.value || analytics.getBest1RM(exerciseKey);
        const formatContextSet = (item) => `${item.reps ?? '—'} × ${item.load ?? '—'} kg`;

        const modalHtml = `
            <div class="modal-overlay" data-action="closeSetModalOnOverlay">
                <div class="modal-content" role="dialog" aria-modal="true" aria-labelledby="set_modal_title" tabindex="-1">
                    <div class="set-modal-title-row">
                        <h3 id="set_modal_title">Set ${setIndex + 1} de ${totalSets}</h3>
                        <div class="set-modal-title-actions">
                            ${!locked ? `
                            <button type="button" class="icon-btn ghost" data-action="deleteSetFromModal" aria-label="Eliminar serie ${setIndex + 1}" title="Eliminar">🗑</button>
                            <button type="button" class="icon-btn ghost" data-action="duplicateSetFromModal" aria-label="Duplicar serie ${setIndex + 1}" title="Duplicar">⧉</button>` : ''}
                            <button type="button" class="icon-btn ghost" data-action="closeSetModal" aria-label="Cancelar" title="Cancelar">✕</button>
                        </div>
                    </div>
                    <div class="card mt-m">
                        <div class="flex justify-between align-center mb-s">
                            <span class="text-small text-muted">Contexto</span>
                            ${best1rm ? `<span class="badge">1RM ${utils.esc(best1rm)} kg</span>` : ''}
                        </div>
                        <div class="flex justify-between text-small">
                            <span>Plan${planSet?.target_rir !== undefined ? ` · RIR ${utils.esc(planSet.target_rir)}` : ''}</span>
                            <strong>${planSet ? utils.esc(formatContextSet(planSet)) : 'Sin plan'}</strong>
                        </div>
                        ${previousSet ? `<div class="flex justify-between text-small mt-s"><span>Serie anterior</span><strong>${utils.esc(formatContextSet(previousSet))}</strong></div>` : ''}
                        ${lastHistory ? `<div class="flex justify-between text-small mt-s"><span>Sesión anterior · serie ${setIndex + 1}</span><strong>${utils.esc(formatContextSet(lastHistory))}</strong></div>` : ''}
                    </div>
                    <div class="card mt-m">
                        <div class="set-modal-fields">
                            <div class="flex-col">
                                <label for="modal_reps" class="text-small text-muted mb-m">Reps</label>
                                <input id="modal_reps" type="text" inputmode="numeric" enterkeyhint="next" value="${utils.esc(reps)}">
                            </div>
                            <div class="flex-col">
                                <label for="modal_load" class="text-small text-muted mb-m">Carga (kg)</label>
                                <input id="modal_load" type="text" inputmode="decimal" enterkeyhint="go" value="${utils.esc(load)}">
                            </div>
                        </div>
                        ${locked ? '' : quickControls(previousSet)}
                    </div>
                    <div class="card">
                        <label id="rir_group_label" class="text-small text-muted mb-m display-block">¿Cuántas repeticiones te quedaban? (RIR · opcional)</label>
                        <div class="rir-selector" role="group" aria-labelledby="rir_group_label" title="Toca de nuevo el valor seleccionado para quitarlo">
                            <button type="button" class="rir-btn ${(set.rir !== null && set.rir !== undefined) ? (set.rir === 0 && !set.rir_is_open_ended ? 'selected' : '') : (selectedRIR === 0 && !selectedRIRIsOpenEnded ? 'selected' : '')}" data-action="selectRIR" data-rir="0" aria-pressed="${(set.rir !== null && set.rir !== undefined) ? (set.rir === 0 && !set.rir_is_open_ended) : (selectedRIR === 0 && !selectedRIRIsOpenEnded)}">0</button>
                            <button type="button" class="rir-btn ${(set.rir !== null && set.rir !== undefined) ? (set.rir === 1 ? 'selected' : '') : (selectedRIR === 1 ? 'selected' : '')}" data-action="selectRIR" data-rir="1" aria-pressed="${(set.rir !== null && set.rir !== undefined) ? (set.rir === 1) : (selectedRIR === 1)}">1</button>
                            <button type="button" class="rir-btn ${(set.rir !== null && set.rir !== undefined) ? (set.rir === 2 ? 'selected' : '') : (selectedRIR === 2 ? 'selected' : '')}" data-action="selectRIR" data-rir="2" aria-pressed="${(set.rir !== null && set.rir !== undefined) ? (set.rir === 2) : (selectedRIR === 2)}">2</button>
                            <button type="button" class="rir-btn ${(set.rir !== null && set.rir !== undefined) ? (set.rir === 3 ? 'selected' : '') : (selectedRIR === 3 ? 'selected' : '')}" data-action="selectRIR" data-rir="3" aria-pressed="${(set.rir !== null && set.rir !== undefined) ? (set.rir === 3) : (selectedRIR === 3)}">3</button>
                            <button type="button" class="rir-btn ${isHistorical4 ? 'selected' : ''}" data-action="selectRIR" data-rir="4" data-rir-open-ended="false" aria-label="RIR 4 histórico" aria-pressed="${isHistorical4}">4</button>
                            <button type="button" class="rir-btn ${isOpen4 ? 'selected' : ''}" data-action="selectRIR" data-rir="4" data-rir-open-ended="true" aria-label="RIR 4 o más" aria-pressed="${isOpen4}">4+</button>
                        </div>
                        ${set.rir === 4 && !set.rir_is_open_ended ? '<p class="text-small text-muted">RIR 4 (histórico). Pulsa 4+ solo si deseas cambiar su significado.</p>' : ''}
                        <div class="flex justify-between text-small text-muted" style="margin-top: 8px;">
                            <span>Fallo</span>
                            <span>Reserva</span>
                        </div>
                    </div>
                    <div class="card">
                        <label for="modal_notes" class="text-small text-muted mb-m display-block">Nota (opcional)</label>
                        <textarea id="modal_notes" rows="2" placeholder="Técnica, sensaciones...">${utils.esc(set.notes || '')}</textarea>
                    </div>
                    <div class="set-modal-actions flex-col gap-s mt-m">
                        ${setModalActionsHtml()}
                    </div>
                </div>
            </div>
        `;
        if (typeof ui.app.insertAdjacentHTML === 'function') {
            ui.app.insertAdjacentHTML('beforeend', modalHtml);
        } else {
            ui.app.innerHTML = modalHtml;
        }
    },
    /**
     * Sistema de delegated listeners para evitar XSS por atributos inline (onclick).
     * Los datos del usuario se pasan como data-attributes (escapados) y se leen
     * en el handler, eliminando la necesidad de interpolar JS en atributos HTML.
     */
    bindDelegated: () => {
        if (ui._delegatedBound) return;
        ui._delegatedBound = true;

        // [Paste-fix] Confirmación explícita cuando el usuario pega en los
        // textareas de importación (vía long-press, teclado o Ctrl+V). El
        // navegador ya rellena el `.value`; aquí sólo damos feedback.
        document.addEventListener?.('paste', (event) => {
            const target = event.target;
            const id = target && target.id;
            if (id !== 'jsonInput' && id !== 'backupJsonInput') return;
            // Diferimos al siguiente tick para leer el valor ya pegado.
            setTimeout(() => {
                const filled = String(target.value || '').trim();
                if (filled.length > 0) {
                    const next = id === 'backupJsonInput' ? 'Fusionar o Sobrescribir' : 'Importar';
                    ui.toast(`✓ Pegado (${filled.length} caracteres) · pulsa ${next}`);
                }
            }, 0);
        });

        document.addEventListener?.('keydown', async (event) => {
            const { getState } = await getUiDeps();
            const state = getState();
            if (!state.modal && !state.setModal) return;
            if (event.key === 'Escape') {
                const { actions } = await import('./actions.js');
                if (state.setModal) {
                    actions.closeSetModal();
                    return;
                }
                if (state.modal) {
                    if (state.modal === 'confirm') {
                        ui.resolveConfirm(false);
                        return;
                    }
                    actions.closeModal();
                }
                return;
            }
            if (event.key !== 'Tab') return;
            const focusable = [...document.querySelectorAll('.modal-content button, .modal-content input, .modal-content select, .modal-content textarea')].filter(element => !element.disabled && !element.hidden);
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        });

        ui.app.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            const target = event.target.closest('[role="button"][data-action]');
            if (!target) return;
            event.preventDefault();
            target.click();
        });

        // [AUD26-1/U-8] La delegación vive en `document` (no en ui.app) para
        // que la barra de descanso global —montada fuera de #app— dispatche
        // sus acciones por el mismo switch. Todo elemento con data-action
        // dentro de #app se comporta igual.
        document.addEventListener?.('input', ({ target }) => {
            if (!target.classList?.contains('chart-slider')) return;
            const chart = target.closest('.session-chart');
            const index = Number(target.value);
            const point = chart.querySelectorAll('circle')[index];
            const pointer = chart.querySelector('.chart-pointer');
            for (const axis of ['cx', 'cy']) pointer.setAttribute(axis, point.getAttribute(axis));
            chart.querySelectorAll('output span').forEach((span, i) => { span.hidden = i !== index; });
        });
        document.addEventListener?.('click', async (e) => {
            const target = e.target.closest('[data-action]');
            if (!target) return;
            const action = target.getAttribute('data-action');
            const get = (name) => {
                const attribute = `data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
                const v = target.getAttribute(attribute);
                return v === null ? null : v;
            };

            const { actions } = await import('./actions.js');
            const { backup } = await import('./backup.js');

            if (target.closest?.('.bottom-nav')) window.scrollTo?.({ top: 0, behavior: 'instant' });
            switch (action) {
                case 'library': await openLibrary(ui); break;
                case 'sessionLibrary': await openLibrary(ui,true); break;
                case 'dismissTrend': localStorage.setItem(get('key'),'1'); target.closest('.card')?.remove(); break;
                case 'weekResult': {
                    const { getState,setState } = await getUiDeps();
                    setState({...getState(),activeWeekId:get('weekId') || getState().activeWeekId,view:'week_result'});
                    await ui.render();
                    break;
                }
                case 'goHome': actions.goHome(); break;
                case 'toggleTheme':
                    // [C.6] Repintar para que el icono 🌙/☀️ no se quede congelado:
                    // el glyph va dentro del innerHTML, cambiar className no lo toca.
                    utils.toggleTheme();
                    ui.render();
                    break;
                case 'openHelp': actions.openHelp(); break;
                case 'openPlanes': actions.openPlanes(); break;
                case 'openCalendar': actions.openCalendar(); break;
                case 'openHistory': actions.openHistory(); break;
                case 'quickPeriod': actions.selectAnalyticsPeriod(get('period')); break;
                case 'openAnalytics': actions.openAnalytics(); break;
                case 'shiftCalendarMonth': actions.shiftCalendarMonth(parseInt(get('delta'), 10)); break;
                case 'calendarToday': actions.calendarToday(); break;
                case 'selectCalendarDay': actions.selectCalendarDay(get('date')); break;
                case 'openCalendarSession': actions.openCalendarSession(get('weekId'), get('sessionId')); break;
                case 'openBackups': actions.openBackups(); break;
                case 'openImport': actions.openImport(); break;
                case 'closeModal': actions.closeModal(); break;
                case 'closeModalOnOverlay': {
                    // [T-38] Solo cerramos si el toque fue en el fondo, no en el contenido.
                    if (target !== e.target) break;
                    const { getState } = await getUiDeps();
                    const modalState = getState();
                    if (modalState.modal === 'confirm') ui.resolveConfirm(false);
                    else if (modalState.modal === 'form') await ui.closeForm();
                    else await actions.closeModal();
                    break;
                }
                case 'discardImport': actions.discardImport(); break;
                case 'confirmSeasonCreate': actions.confirmSeasonCreate(); break;
                case 'deleteSeasonFromManage': actions.deleteSeasonFromManage(get('seasonId')); break;
                case 'copyLLMPrompt': actions.copyLLMPrompt(); break;
                case 'pasteFromClipboard': actions.pasteFromClipboard(); break;
                case 'doImport': actions.doImport(); break;
                case 'confirmImportSession': actions.confirmImportSession(); break;
                case 'exportSession': actions.exportSession(get('weekId'), get('sessionId')); break;
                case 'health16': await healthAction(get('cmd'),ui); break;
                case 'sync15': await syncAction(get('cmd'),ui);break;
                case 'savePortable': await savePortable(ui); break;
                case 'pickPortable': document.getElementById('backupFileUpload').click(); break;
                case 'undoImport': await undoImport(ui,actions); break;
                case 'downloadAllBackups': backup.downloadAll(); break;
                case 'pasteBackupFromClipboard': actions.pasteBackupFromClipboard(); break;
                case 'restoreFromBackupJSON': actions.restoreFromBackupJSON(get('mode')); break;
                case 'downloadAll1RMsJSON': actions.downloadAll1RMsJSON(); break;
                case 'downloadAll1RMsCSV': actions.downloadAll1RMsCSV(); break;
                case 'createManualWeek': logic.createManualWeek(); break;
                case 'createSeason': actions.createSeason(); break;
                case 'closeActiveSeason': actions.closeActiveSeason(); break;
                case 'manageSeasons': actions.manageSeasons(); break;
                case 'exportSeasonJSON': actions.exportSeasonJSON(get('seasonId')); break;
                case 'editGoal': actions.editGoal(get('exKey')); break;
                case 'clearGoal': actions.storeGoal(get('exKey'), null); break;
                case 'openSettings': actions.openSettings(); break;
                case 'toggleSaveVibration':
                    try {
                        localStorage.setItem('strength_save_vibration', utils.hapticsEnabled() ? 'off' : 'on');
                        ui._lastRenderKey = null;
                        await ui.render();
                    } catch { ui.toast('No se pudo guardar la preferencia.'); }
                    break;
                case 'backToSession': actions.goBack(); break;
                case 'shareSummary': actions.shareSummary(); break;
                case 'exportReport': actions.exportReport(); break;
                case 'viewReport': actions.viewReport(); break;
                case 'finishSession': actions.finishSession(); break;
                case 'exportAllRMs': actions.exportAllRMs(); break;
                case 'copyPrevious':
                case 'undoAdjustment':
                case 'adjustSet': adjustSet(target); break;
                case 'selectRIR': actions.selectRIR(parseInt(get('rir'), 10), get('rirOpenEnded') === 'true', target); break;
                case 'saveSet': actions.saveSet(); break;
                case 'closeSetModalOnOverlay': {
                    // [AUD26-1/U-3] Tap en el margen: si hay cambios sin guardar,
                    // confirmar inline (el diálogo global de confirm sustituiría
                    // ui.app.innerHTML y destruiría el propio modal de serie).
                    if (e.target !== target) break;
                    if (!(await actions.isSetModalDirty())) { await actions.closeSetModal(); break; }
                    const setActionsRow = document.querySelector('.set-modal-actions');
                    if (!setActionsRow) { await actions.closeSetModal(); break; }
                    setActionsRow.innerHTML = `
                        <span class="text-small text-muted">¿Descartar los cambios sin guardar?</span>
                        <div class="flex gap-s">
                            <button type="button" class="ghost w-full" data-action="keepEditingSet">Seguir editando</button>
                            <button type="button" class="danger w-full" data-action="discardSetChanges">Descartar</button>
                        </div>`;
                    break;
                }
                case 'closeSetModal': await actions.closeSetModal(); break;
                // [AUD26-1/S-6] 🗑/⧉ de la fila de series → modal de la serie.
                // Se cierra el modal primero (la acción repinta la vista) y se
                // aplica sobre el set que el modal tenía abierto.
                case 'deleteSetFromModal':
                case 'duplicateSetFromModal': {
                    const { getState: getModalState } = await getUiDeps();
                    const m = getModalState().setModal || {};
                    await actions.closeSetModal();
                    if (action === 'deleteSetFromModal') {
                        await actions.deleteSet(m.wId, m.sId, m.exId, m.setIndex);
                    } else {
                        const { logic: modalLogic } = await import('./logic.js');
                        await modalLogic.duplicateSet(m.wId, m.sId, m.exId, m.setIndex);
                    }
                    break;
                }
                case 'keepEditingSet': {
                    const setActionsRow = document.querySelector('.set-modal-actions');
                    if (setActionsRow) setActionsRow.innerHTML = setModalActionsHtml();
                    break;
                }
                case 'discardSetChanges': await actions.closeSetModal(); break;
                case 'openWeek': actions.openWeek(get('weekId')); break;
                case 'trainToday': actions.openSession(get('sessionId'), get('weekId')); break;
                case 'openSession': actions.openSession(get('sessionId')); break;
                case 'openExercise': actions.openExercise(get('exerciseId')); break;
                case 'openExerciseHistory': actions.openExerciseHistory(get('exKey') || get('exName')); break;
                case 'deleteWeek': logic.deleteWeek(get('weekId')); break;
                case 'addSessionToWeek': logic.addSessionToWeek(get('weekId')); break;
                case 'addNewExerciseToSession': logic.addNewExerciseToSession(get('weekId'), get('sessionId')); break;
                case 'toggleComplete': logic.toggleComplete(get('weekId'), get('sessionId'), get('exerciseId')); break;
                case 'addSet': logic.addSet(get('weekId'), get('sessionId'), get('exerciseId')); break;
                case 'openSetModal': actions.openSetModal(get('weekId'), get('sessionId'), get('exerciseId'), parseInt(get('setIdx'), 10)); break;
                case 'exportWeek': actions.exportWeek(); break;
                case 'exportExerciseCSV': actions.exportExerciseCSV(get('exKey') || get('exName')); break;
                case 'exportExerciseJSON': actions.exportExerciseJSON(get('exKey') || get('exName')); break;
                case 'loadMorePlanes': actions.loadMorePlanes(); break;
                case 'loadMoreHistory': actions.loadMoreHistory(); break;
                case 'loadMoreObservations': actions.loadMoreObservations(); break;
                case 'loadMoreRecords': actions.loadMoreRecords(); break;
                case 'resolveConflictChoice': actions.resolveConflictChoice(get('choice')); break;
                case 'resolveAllConflicts': actions.resolveAllConflicts(get('choice')); break;
                case 'restoreBackup': actions.restoreBackup(get('timestamp')); break;
                case 'downloadBackup': backup.download(get('timestamp'), ui.toast); break;
                case 'confirmDialogYes': ui.resolveConfirm(true); break;
                case 'confirmDialogNo': ui.resolveConfirm(false); break;
                case 'closeForm': ui.closeForm(); break;
                case 'confirmImportPreview': actions.confirmImportPreview(); break;
                case 'editSession': actions.editSession(); break;
                case 'editExercise': actions.editExercise(); break;
                case 'deleteExercise': actions.deleteExercise(); break;
                case 'deleteSet': actions.deleteSet(get('weekId'), get('sessionId'), get('exerciseId'), parseInt(get('setIdx'), 10)); break;
                case 'reopenSession': actions.reopenSession(); break;
                case 'duplicateSet': logic.duplicateSet(get('weekId'), get('sessionId'), get('exerciseId'), parseInt(get('setIdx'), 10)); break;
                case 'useLastValidSet': actions.useLastValidSet(); break;
                case 'restTimerStart': actions.startRestTimer(parseInt(get('seconds'), 10)); break;
                case 'restTimerToggle': actions.toggleRestTimer(); break;
                case 'restTimerCancel': actions.cancelRestTimer(); break;
                default: break;
            }
        });

        ui.app.addEventListener('change', async (e) => {
            const target = e.target.closest('[data-change-action]');
            if (!target) return;
            const action = target.getAttribute('data-change-action');
            const get = (name) => {
                const attribute = `data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
                return target.getAttribute(attribute);
            };
            const { actions } = await import('./actions.js');

            switch (action) {
                case 'scheduleBackup':
                    localStorage.setItem('schedule14',target.value);
                    await periodic();
                    ui._lastRenderKey=null;
                    await ui.render();
                    ui.toast(target.value==='0'?'Programación desactivada':'Programación guardada');
                    break;
                case 'rememberChoice':
                case 'libraryChoice': {
                    const { getState } = await getUiDeps();
                    const preview = getState().importPreview;
                    const question = preview?.questions?.[Number(get('index'))];
                    if (question && action==='rememberChoice') (preview.remember ||= {})[question.token]=target.checked;
                    else if (question) preview.decisions[question.token] = target.value;
                    break;
                }
                case 'selectAnalyticsPeriod': actions.selectAnalyticsPeriod(target.value); break;
                case 'selectAnalyticsVariant': actions.selectAnalyticsVariant(target.value); break;
                case 'updateScheduledDate': actions.updateScheduledDate(target.type === 'checkbox' ? target.checked : target.value, get('weekId'), get('sessionId')); break;
                case 'updateImportSessionField': actions.updateImportSessionField(get('field'), target.value); break;
                case 'updateImportScheduleField': actions.updateImportScheduleField(get('field'), target.type === 'checkbox' ? target.checked : target.value); break;
                case 'handleFileSelect':
                    await actions.handleFileSelect(target).catch((error) => console.warn('Error al cargar archivo:', error));
                    break;
                case 'handleBackupFileSelect':
                    await actions.handleBackupFileSelect(target).catch((error) => console.warn('Error al cargar backup:', error));
                    document.getElementById('backupJsonInput')?.scrollIntoView?.({block:'center'});
                    break;
                case 'updateSessionNote':
                    logic.updateSessionNote(get('weekId'), get('sessionId'), target.value);
                    break;
                case 'updateExerciseNote':
                    logic.updateExerciseNote(get('weekId'), get('sessionId'), get('exerciseId'), target.value);
                    break;
                case 'updateExerciseRecommendations':
                    logic.updateExerciseRecommendations(get('weekId'), get('sessionId'), get('exerciseId'), target.value);
                    break;
                case 'updateSetReps': {
                    const setIdx = parseInt(get('setIdx'), 10);
                    logic.updateSet(get('weekId'), get('sessionId'), get('exerciseId'), setIdx, { reps: target.value });
                    // [C.3] Refrescar el check ○/✔: sin esto la fila quedaba
                    // con el estado anterior hasta el siguiente render completo.
                    // [AUD26-1/U-11] Parsing coma/punto para el check.
                    const parsedReps = utils.parseDecimal(target.value);
                    ui.patchSetRow(setIdx, { reps: target.value, isDone: parsedReps !== null && parsedReps > 0 });
                    break;
                }
                case 'updateSetLoad': {
                    const setIdx = parseInt(get('setIdx'), 10);
                    logic.updateSet(get('weekId'), get('sessionId'), get('exerciseId'), setIdx, { load: target.value });
                    ui.patchSetRow(setIdx, { load: target.value });
                    break;
                }
                default:
                    break;
            }
        });

        ui.app.addEventListener?.('input', async (e) => {
            const target = e.target.closest?.('[data-input-action]');
            if (!target) return;
            const action = target.getAttribute('data-input-action');
            if (action === 'filterSeasonPriorities') ui.filterSeasonPriorities(target);
            else if (action === 'filterPlanes') ui.setListQuery('planesQuery', target.value, 'filterPlanes', target.selectionStart);
            else if (action === 'filterHistory') ui.setListQuery('historyQuery', target.value, 'filterHistory', target.selectionStart);
        });

        // [AUD26-1/U-12] Enter en los campos numéricos: en el modal de serie
        // salta al siguiente campo (reps → carga) o guarda (carga → ✓ Guardar);
        // en filas en línea solo confirma (blur → change).
        // [AUD26-1/S-6] Los inputs de "Ajustar Plan" ya no viven en la
        // pantalla de ejercicio: el plan se edita en el modal de edición.
        ui.app.addEventListener('keydown', async (e) => {
            if (e.key !== 'Enter') return;
            const target = e.target;
            if (!target || target.tagName !== 'INPUT') return;
            if (target.id === 'modal_reps') {
                e.preventDefault();
                document.getElementById('modal_load')?.focus();
            } else if (target.id === 'modal_load') {
                e.preventDefault();
                target.blur();
                const { actions } = await import('./actions.js');
                await actions.saveSet();
            } else if (/^(reps|load)_\d+$/.test(target.id)) {
                e.preventDefault();
                target.blur();
            }
        });

        ui.app.addEventListener('submit', async (e) => {
            const form = e.target.closest('[data-submit-action]');
            if (!form) return;
            e.preventDefault();
            const submitAction = form.getAttribute('data-submit-action');
            if (submitAction === 'submitSeasonForm') {
                const { actions } = await import('./actions.js');
                await actions.submitSeasonForm();
            } else if (submitAction === 'submitGenericForm') {
                await ui.submitForm();
            }
        });

        // [AUD26-1/U-8] Arranque de la barra de descanso global: se monta una
        // sola vez fuera de #app y queda suscrita al timer (idempotente: los
        // bindTimerBar sueltos de las vistas antiguas siguen siendo no-op).
        ui.ensureTimerBar();
        ui.bindTimerBar();
    }
};

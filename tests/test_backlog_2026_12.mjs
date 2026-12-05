/**
 * ============================================================================
 * REGRESIONES — BACKLOG AUDITORÍA 2026-12 (fases 3-4)
 * ============================================================================
 * S-1  Modal de serie: un único "Guardar" (RIR opcional); tocar de nuevo un
 *      RIR seleccionado lo quita. Sustituye a saveSetWithRIR +
 *      saveSetWithoutRIR (dos CTAs que competían, pedido explícito §4).
 *
 * Los casos se irán añadiendo aquí conforme se cierren el resto de ítems
 * (mismo patrón que tests/test_audit_2026_12.mjs).
 */
import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};

const nodes = Object.create(null);
// Sin insertAdjacentHTML: renderSetModal cae al fallback innerHTML y las
// aserciones leen app.innerHTML (mismo patrón que tests/test_ui_p3.mjs).
const app = {
    innerHTML: '',
    addEventListener: () => {},
    classList: { add: () => {}, remove: () => {} }
};
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => id === 'app' ? app : (nodes[id] || null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { restTimer } = await import(moduleUrl('restTimer.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));

// Silenciar efectos de UI (patrón test_audit_2026_12.mjs).
ui.render = async () => {};
ui.toast = () => {};
ui.closeSetModalOverlay = () => {};
ui.patchSetRow = () => {};
ui.syncRenderKey = () => {};
ui.bindTimerBar = () => {};

let passed = 0;
const test = async (name, fn) => {
    try {
        await fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

const baseDb = () => ({
    schema_version: 3,
    seasons: {},
    modified_at: '2026-12-05T10:00:00Z',
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1, source: 'Manual' },
            sessions: [{
                session_id: 's1',
                title: 'Día 1',
                session_completion: { status: 'in_progress', started_at: null, completed_at: null },
                exercises: [{
                    exercise_id: 'e1',
                    name: 'Press banca',
                    machine_name: 'General',
                    baseline: { set_plan: [{ reps: 8, load: 80 }] },
                    override: null,
                    execution: { sets: [{ reps: 8, load: 80, rir: 4, rir_is_open_ended: false, notes: '' }] },
                    completion: { status: 'pending', completed_at: null },
                    notes: '',
                    modified_at: '2026-12-05T10:00:00Z'
                }]
            }]
        }
    }
});

const setModalState = () => ({
    ...getState(),
    view: 'session',
    setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 0 },
    selectedRIR: null,
    selectedRIRIsOpenEnded: false
});

const firstSet = () => getDb().weeks.w1.sessions[0].exercises[0].execution.sets[0];

console.log('--- Backlog 2026-12 Fase 3: S-1 un solo guardado (RIR opcional) ---');

await test('el modal tiene un único guardado (saveSet) y ya no "Guardar sin RIR"', async () => {
    setDb(baseDb());
    setState(setModalState());
    await ui.renderSetModal();
    const html = app.innerHTML;
    const saves = html.match(/data-action="saveSet"/g) || [];
    assert.equal(saves.length, 1, 'debe existir exactamente un botón de guardado');
    assert.doesNotMatch(html, /saveSetWithRIR|saveSetWithoutRIR|Guardar sin RIR/, 'los CTAs antigos deben desaparecer');
    assert.match(html, /data-action="closeSetModal"/, 'el Cancelar explícito (U-3) se mantiene');
});

await test('saveSet sin RIR seleccionado persiste rir:null', async () => {
    setDb(baseDb());
    setState({ ...setModalState(), selectedRIR: null, selectedRIRIsOpenEnded: false });
    nodes.modal_reps = { value: '8' };
    nodes.modal_load = { value: '80' };
    nodes.modal_notes = { value: '' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.rir, null, 'sin RIR la serie se guarda con rir null');
    assert.equal(set.rir_is_open_ended, false);
    assert.equal(set.reps, 8);
    assert.equal(set.load, 80);
});

await test('saveSet con RIR seleccionado lo persiste', async () => {
    setDb(baseDb());
    setState({ ...setModalState(), selectedRIR: 2, selectedRIRIsOpenEnded: false });
    nodes.modal_reps = { value: '7' };
    nodes.modal_load = { value: '82.5' };
    nodes.modal_notes = { value: 'buena sensación' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.rir, 2);
    assert.equal(set.load, 82.5);
    assert.equal(set.notes, 'buena sensación');
});

await test('tocar de nuevo un RIR seleccionado lo quita (toggle off)', async () => {
    setDb(baseDb());
    setState({ ...setModalState(), selectedRIR: 3, selectedRIRIsOpenEnded: false });
    const btnSeleccionado = { classList: { contains: () => true, add: () => {}, remove: () => {} } };
    await actions.selectRIR(3, false, btnSeleccionado);
    assert.equal(getState().selectedRIR, null, 'el segundo tap debe limpiar la selección');
    assert.equal(getState().selectedRIRIsOpenEnded, false);

    const btnNuevo = { classList: { contains: () => false, add: () => {}, remove: () => {} } };
    await actions.selectRIR(1, false, btnNuevo);
    assert.equal(getState().selectedRIR, 1, 'un tap nuevo selecciona');
});

console.log('--- Backlog 2026-12 Fase 3: S-7 calendario (3 estados + tipografía) ---');

const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const cellHtml = (html, date) => {
    const idx = html.indexOf(`data-date="${date}"`);
    assert.notEqual(idx, -1, `debe existir la celda ${date}`);
    // La celda es un <button …>…</button>: tomamos el tramo desde su clase.
    const start = html.lastIndexOf('class="calendar-day', idx);
    const end = html.indexOf('</button>', idx);
    return html.slice(start, end);
};

await test('S-7: cada día luce un único estado de datos (done > vencido > planificado)', async () => {
    const today = new Date();
    const hoy = isoDate(today);
    // Ancla robusta sin depender del día del mes: el último día del mes
    // anterior y sus vecinos (siempre dentro del mes anterior).
    const lastPrev = new Date(today.getFullYear(), today.getMonth(), 0);
    const dOverdue = isoDate(shiftDays(lastPrev, -2)); // pendiente → vencido
    const dDone = isoDate(lastPrev);                    // completada con plan → hecho
    const dUnplanned = isoDate(shiftDays(lastPrev, -1)); // completada sin plan → hecho
    const dPureOverdue = isoDate(shiftDays(lastPrev, -3)); // pendiente sola → vencido puro

    setDb({
        schema_version: 3,
        seasons: {},
        modified_at: '2026-12-05T10:00:00Z',
        weeks: {
            w1: {
                week: { week_id: 'w1', week_number: 1, source: 'Manual' },
                sessions: [
                    // Hoy pendiente → planificado (+ hoy).
                    { session_id: 's1', title: 'Hoy', scheduled_date: hoy, session_completion: { status: 'in_progress', started_at: null, completed_at: null } },
                    // Pendiente en el pasado → vencido.
                    { session_id: 's2', title: 'Sin hacer', scheduled_date: dOverdue, session_completion: { status: 'pending', started_at: null, completed_at: null } },
                    // Completada con plan en el mismo día vencido → hecho gana.
                    { session_id: 's3', title: 'Hecha', scheduled_date: dOverdue, session_completion: { status: 'completed', started_at: dOverdue, completed_at: dOverdue } },
                    // Completada sin plan → también "hecho".
                    { session_id: 's4', title: 'Fuera', scheduled_date: null, session_completion: { status: 'completed', started_at: dUnplanned, completed_at: dUnplanned } },
                    // Completada con plan el último día del mes anterior.
                    { session_id: 's5', title: 'Hecha con plan', scheduled_date: dDone, session_completion: { status: 'completed', started_at: dDone, completed_at: dDone } },
                    // Pendiente sola en el pasado → vencido puro.
                    { session_id: 's6', title: 'Vencida', scheduled_date: dPureOverdue, session_completion: { status: 'pending', started_at: null, completed_at: null } }
                ]
            }
        }
    });

    // Mes actual: la celda de hoy es planificado.
    setState({ ...getState(), view: 'calendar', calendarMonth: { year: today.getFullYear(), month: today.getMonth() }, calendarSelectedDay: null, setModal: null, modal: null });
    await ui.renderCalendar();
    const hoyCell = cellHtml(app.innerHTML, hoy);
    assert.match(hoyCell, /calendar-day planned/, 'hoy pendiente → planned');
    assert.doesNotMatch(hoyCell, /calendar-day done|calendar-day overdue/, 'hoy no debe mezclar estados');

    // Mes anterior: estados vencido/hecho con prioridad y clase única.
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    setState({ ...getState(), calendarMonth: { year: prev.getFullYear(), month: prev.getMonth() } });
    await ui.renderCalendar();
    const html = app.innerHTML;

    const doneCell = cellHtml(html, dOverdue);
    assert.match(doneCell, /calendar-day done/, 'día con sesión completada → done');
    assert.doesNotMatch(doneCell, /calendar-day overdue|calendar-day planned/, 'done tiene prioridad (estado único)');

    const unplannedCell = cellHtml(html, dUnplanned);
    assert.match(unplannedCell, /calendar-day done/, 'completada fuera de plan se integra en done');

    const plannedDoneCell = cellHtml(html, dDone);
    assert.match(plannedDoneCell, /calendar-day done/, 'completada con plan → done');

    const pureOverdueCell = cellHtml(html, dPureOverdue);
    assert.match(pureOverdueCell, /calendar-day overdue/, 'día solo con sesiones vencidas → overdue');
    assert.doesNotMatch(pureOverdueCell, /calendar-day planned|calendar-day done/, 'overdue es estado único');

    assert.doesNotMatch(html, /completed-planned|completed-unplanned/, 'las clases de 4 estados han desaparecido');
    assert.match(html, /legend-dot done/, 'la leyenda muestra el estado hecho');
    assert.doesNotMatch(html, /Fuera de plan<\/span>/, 'la leyenda se queda en 3 estados');
});

console.log(`Backlog 2026-12 fase 3: ${passed} regresiones superadas`);

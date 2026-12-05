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

console.log(`Backlog 2026-12 fase 3: ${passed} regresiones superadas`);

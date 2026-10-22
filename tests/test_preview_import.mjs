// Fase 4: flujo de previsualización de importación.
// doImport() debe validar antes de mutar el estado y confirmImportPreview()
// debe limpiar el modal y pasar la semana limpia a logic.createWeekFromImport.
import assert from 'node:assert/strict';

const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => { storage[key] = String(value); } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => Object.keys(storage).forEach((key) => delete storage[key]) }
});
globalThis.localStorage = storage;

const element = (extra = {}) => ({
    innerHTML: '',
    innerText: '',
    value: '',
    classList: { add: () => {}, remove: () => {} },
    ...extra
});
const jsonInput = element();
const toastEl = element();
const appEl = element();
const overrides = { jsonInput, toast: toastEl, app: appEl };

globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => overrides[id] || element(),
    querySelector: () => null,
    addEventListener: () => {},
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };
Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { readText: async () => '' } },
    configurable: true
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { actions } = await import(moduleUrl('actions.js'));
const { logic } = await import(moduleUrl('logic.js'));
const { getState, setState, setDb } = await import(moduleUrl('data.js'));

const WEEK_JSON = JSON.stringify({
    week_ref: { week_id: 'w_import', week_number: 3, source: 'Manual' },
    sessions: [
        {
            session_id: 's1',
            title: 'Día 1 — Empuje',
            exercises: [
                { exercise_id: 'bench_press', name: 'Press banca', baseline: { planned_sets: 3, planned_reps: 8, planned_load: 80 }, execution: { sets: [{ reps: 8, load: 80, rir: 2 }, { reps: 8, load: 80, rir: 2 }, { reps: 7, load: 80, rir: 1 }] } },
                { exercise_id: 'squat', name: 'Sentadilla', baseline: { planned_sets: 3, planned_reps: 5, planned_load: 100 }, execution: { sets: [{ reps: 5, load: 100, rir: 2 }, { reps: 5, load: 100, rir: 2 }, { reps: 5, load: 100, rir: 2 }] } }
            ]
        },
        {
            session_id: 's2',
            title: 'Día 2 — Tirón',
            exercises: [
                { exercise_id: 'row', name: 'Remo', baseline: { planned_sets: 3, planned_reps: 10, planned_load: 60 }, execution: { sets: [{ reps: 10, load: 60, rir: 2 }, { reps: 10, load: 60, rir: 2 }, { reps: 10, load: 60, rir: 2 }] } }
            ]
        }
    ],
    schema_version: 3
});

const reset = (weeks = {}) => {
    setDb({ schema_version: 3, seasons: {}, weeks, modified_at: '2026-08-25T10:00:00Z' });
    setState({ ...getState(), modal: null, importPreview: null, view: 'planes' });
    jsonInput.value = '';
    toastEl.innerText = '';
};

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

console.log('--- Fase 4: previsualización de importación ---');

await test('contenido vacío → aviso y sin previsualización', async () => {
    reset();
    jsonInput.value = '   ';
    await actions.doImport();
    assert.equal(toastEl.innerText, '⚠️ Contenido vacío');
    assert.equal(getState().modal, null);
    assert.equal(getState().importPreview, null);
});

await test('JSON inválido → aviso y el estado queda intacto', async () => {
    reset();
    jsonInput.value = '{esto no es json';
    await actions.doImport();
    assert.match(toastEl.innerText, /^⚠️/);
    assert.equal(getState().modal, null);
    assert.equal(getState().importPreview, null);
});

await test('JSON válido → abre import_preview con los recuentos correctos', async () => {
    reset();
    jsonInput.value = WEEK_JSON;
    await actions.doImport();
    const preview = getState().importPreview;
    assert.equal(getState().modal, 'import_preview');
    assert.equal(preview.weekNumber, 3);
    assert.equal(preview.sessions, 2);
    assert.equal(preview.exercises, 3);
    assert.equal(preview.sets, 9);
    assert.deepEqual(preview.sessionTitles, ['Día 1 — Empuje', 'Día 2 — Tirón']);
    assert.deepEqual(preview.warnings, []);
});

await test('semana con el mismo ID → avisa de fusión', async () => {
    reset({ w_import: { week: { week_number: 3 }, sessions: [] } });
    jsonInput.value = WEEK_JSON;
    await actions.doImport();
    assert.equal(getState().modal, 'import_preview');
    assert.equal(
        getState().importPreview.warnings.some((w) => w.includes('fusionará')),
        true
    );
});

await test('sin semana preexistente → no hay advertencias', async () => {
    reset({ otra_semana: { week: { week_number: 1 }, sessions: [] } });
    jsonInput.value = WEEK_JSON;
    await actions.doImport();
    assert.deepEqual(getState().importPreview.warnings, []);
});

await test('confirmImportPreview entrega la semana limpia y cierra el modal', async () => {
    reset();
    jsonInput.value = WEEK_JSON;
    await actions.doImport();

    const received = [];
    const original = logic.createWeekFromImport;
    logic.createWeekFromImport = async (week) => { received.push(week); return week.week.week_id; };

    await actions.confirmImportPreview();

    assert.equal(received.length, 1, 'createWeekFromImport debe llamarse una vez');
    assert.equal(received[0].week.week_id, 'w_import');
    assert.equal(received[0].sessions.length, 2);
    assert.equal(getState().modal, null);
    assert.equal(getState().importPreview, null);

    logic.createWeekFromImport = original;
});

await test('confirmImportPreview sin pendiente → no hace nada', async () => {
    reset();
    jsonInput.value = WEEK_JSON;
    await actions.doImport();

    const original = logic.createWeekFromImport;
    let calls = 0;
    logic.createWeekFromImport = async () => { calls += 1; };

    await actions.confirmImportPreview();
    assert.equal(calls, 1, 'primera confirmación consume la semana pendiente');
    await actions.confirmImportPreview();
    assert.equal(calls, 1, 'la segunda confirmación es un no-op');

    logic.createWeekFromImport = original;
});

console.log(`Previsualización de importación: ${passed}/7 superados`);

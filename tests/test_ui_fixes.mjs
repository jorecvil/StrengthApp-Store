// Fase 5 (revisión): correcciones de UI.
//   C.1 addSet siembra reps/load en null y la fila no sale ya completada
//   C.2 useLastValidSet repinta cuando la serie no existía en el DOM
//   C.3 el change de reps/carga refresca el check ○/✔
//   C.4 el buscador filtra ANTES de paginar (antes sólo veía la página 1)
//   C.5 el contador usa el máximo entre plan y series extra
//   C.6 toggleTheme repinta para que el icono no se quede congelado
import assert from 'node:assert/strict';

const handlers = new Map();
const app = {
    innerHTML: '',
    addEventListener: (type, handler) => handlers.set(type, handler),
    classList: { add: () => {}, remove: () => {} }
};
const nodeOverrides = {};

const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => { storage[key] = String(value); } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => Object.keys(storage).forEach((key) => delete storage[key]) }
});
globalThis.localStorage = storage;

globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => (id === 'app' ? app : (nodeOverrides[id] ?? null)),
    // [AUD26-1/U-8] La delegación de click vive en document (la barra de
    // descanso global se monta fuera de #app); el stub captura ambos planos.
    addEventListener: (type, handler) => handlers.set(type, handler),
    querySelector: () => null,
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };
Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { readText: async () => '' } },
    configurable: true
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { logic } = await import(moduleUrl('logic.js'));
const { analytics } = await import(moduleUrl('analytics.js'));
const { getState, setState, setDb, getDb } = await import(moduleUrl('data.js'));
const { utils } = await import(moduleUrl('utils.js'));
const { DB_SCHEMA_VERSION } = await import(moduleUrl('config.js'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

const set = (overrides) => ({
    set_index: 0, reps: null, load: null, rir: null, rir_is_open_ended: false,
    notes: '', is_extra: false, completed_at: null, ...overrides
});

const exercise = (sets) => ({
    exercise_id: 'bench_press',
    name: 'Press banca',
    machine_name: 'General',
    equipment_csv_name: 'General',
    baseline: { planned_sets: 3, planned_reps: 8, planned_load: 80 },
    override: null,
    target_1rm: null,
    notes: '',
    completion: { status: 'pending', completed_at: null },
    modified_at: utils.isoNow(),
    execution: { sets }
});

const makeDb = (sets) => ({
    schema_version: DB_SCHEMA_VERSION,
    modified_at: utils.isoNow(),
    seasons: {},
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1, source: 'Manual', notes: 'una semana' },
            modified_at: utils.isoNow(),
            sessions: [{
                session_id: 's1',
                title: 'Día 1',
                scheduled_date: '2026-01-05',
                session_notes: '',
                estimated_duration_min: 60,
                goal_summary: 'Fuerza',
                modified_at: utils.isoNow(),
                session_completion: { status: 'in_progress', started_at: utils.isoNow(), completed_at: null },
                exercises: [exercise(sets)]
            }]
        }
    }
});

const showSession = () => {
    setState({
        ...getState(), view: 'session', activeWeekId: 'w1', activeSessionId: 's1',
        modal: null, setModal: null, dialog: null, form: null
    });
    ui._lastRenderKey = null;
    ui._lastBaseKey = null;
};

const showExercise = () => {
    setState({
        ...getState(), view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1',
        activeExerciseId: 'bench_press',
        modal: null, setModal: null, dialog: null, form: null
    });
    ui._lastRenderKey = null;
    ui._lastBaseKey = null;
};

const extraSets = () => [
    set({ set_index: 0, reps: 8, load: 80, completed_at: utils.isoNow() }),
    set({ set_index: 1, reps: 0, load: 0 }),
    set({ set_index: 2, reps: null, load: null }),
    set({ set_index: 3, reps: null, load: null, is_extra: true })
];

console.log('--- Fase 5: correcciones de UI ---');

/* ------------------------------------------------------------------ C.1 */
await test('C.1 addSet crea la serie con reps/load en null', async () => {
    setDb(makeDb([set({ reps: 8, load: 80 })]));
    showSession();
    await logic.addSet('w1', 's1', 'bench_press');
    const sets = getDb().weeks.w1.sessions[0].exercises[0].execution.sets;
    assert.equal(sets.length, 2, 'debe añadir una serie');
    assert.equal(sets[1].reps, null, 'reps debe ser null para que la fila salga ○');
    assert.equal(sets[1].load, null, 'load en null para que muestre el valor del plan');
    assert.equal(sets[1].completed_at, null, 'una serie vacía no está completada');
});

/* ------------------------------------------------------------------ C.5 */
await test('C.5 el contador usa el máximo entre plan y series extra', async () => {
    setDb(makeDb(extraSets()));
    showSession();
    await ui.render();
    assert.match(app.innerHTML, /1 de 4 series/, '3 de plan + 1 extra => "1 / 4", ni "1 / 3" ni "4 / 3"');
    assert.equal((app.innerHTML.match(/check-btn/g) || []).length, 0, 'en la vista de sesión no hay checks');
});

await test('C.1/C.5 la fila sólo sale ✔ con reps > 0', async () => {
    setDb(makeDb(extraSets()));
    showExercise();
    await ui.render();
    assert.equal((app.innerHTML.match(/aria-label="Editar serie/g) || []).length,1);
    assert.equal((app.innerHTML.match(/data-action="openSetModal"/g) || []).length,4);
    assert.match(app.innerHTML,/data-compact-set="1"/);
    assert.match(app.innerHTML,/Registrar serie 2/);
    localStorage.setItem('exerciseLayout','detailed');
    await ui.renderExercise();
    localStorage.removeItem('exerciseLayout');
    const html = app.innerHTML;
    assert.equal((html.match(/check-btn done/g) || []).length, 1, 'sólo la serie con reps > 0 sale como ✔');
    assert.equal((html.match(/check-btn /g) || []).length, 4, 'las 4 series deben tener su botón');
});

/* ------------------------------------------------------------------ C.3 */
await test('C.3 el change de reps/carga refresca el check de la fila', async () => {
    ui.bindDelegated();
    const change = handlers.get('change');
    assert.ok(change, 'debe existir el listener de change');

    const patched = [];
    const updated = [];
    const origPatch = ui.patchSetRow;
    const origUpdate = logic.updateSet;
    ui.patchSetRow = (idx, data) => patched.push([idx, data]);
    logic.updateSet = async (...args) => updated.push(args);
    const fakeTarget = (action, value, data) => {
        const el = { value, getAttribute: (n) => (n === 'data-change-action' ? action : (data[n] ?? null)) };
        el.closest = () => el;
        return el;
    };
    try {
        await change({ target: fakeTarget('updateSetReps', '8', {
            'data-week-id': 'w1', 'data-session-id': 's1', 'data-exercise-id': 'bench_press', 'data-set-idx': '2'
        }) });
        await change({ target: fakeTarget('updateSetReps', '', {
            'data-week-id': 'w1', 'data-session-id': 's1', 'data-exercise-id': 'bench_press', 'data-set-idx': '2'
        }) });
        await change({ target: fakeTarget('updateSetLoad', '82.5', {
            'data-week-id': 'w1', 'data-session-id': 's1', 'data-exercise-id': 'bench_press', 'data-set-idx': '2'
        }) });
    } finally {
        ui.patchSetRow = origPatch;
        logic.updateSet = origUpdate;
    }

    assert.equal(updated.length, 3, 'las tres acciones deben llegar a logic.updateSet');
    assert.deepEqual(patched[0], [2, { reps: '8', isDone: true }], 'reps 8 => ✔');
    assert.deepEqual(patched[1], [2, { reps: '', isDone: false }], 'vaciar la serie => ○');
    assert.deepEqual(patched[2], [2, { load: '82.5' }], 'la carga sólo cambia el valor');
});

/* ------------------------------------------------------------------ C.2 */
await test('C.2 useLastValidSet repinta cuando la serie todavía no existe', async () => {
    const db = makeDb([
        set({ set_index: 0, reps: 8, load: 80 }),
        set({ set_index: 1, reps: 8, load: 80 })
    ]);
    setDb(db);
    showSession();

    const orig = {
        key: analytics.exerciseKey,
        history: analytics.getExerciseHistory,
        render: ui.render,
        patch: ui.patchSetRow
    };
    let renders = 0;
    const patches = [];
    analytics.exerciseKey = () => 'bench_press';
    analytics.getExerciseHistory = () => [{ date: '2026-01-01', reps: 10, load: 90, rir: 2 }];
    ui.render = async () => { renders += 1; };
    ui.patchSetRow = (...args) => patches.push(args);
    try {
        await actions.useLastValidSet();
    } finally {
        analytics.exerciseKey = orig.key;
        analytics.getExerciseHistory = orig.history;
        ui.render = orig.render;
        ui.patchSetRow = orig.patch;
    }

    const sets = getDb().weeks.w1.sessions[0].exercises[0].execution.sets;
    assert.equal(sets.length, 3, 'updateSet debe haber creado la tercera serie');
    assert.equal(patches.length, 0, 'no debe parchear una fila que no está en el DOM');
    assert.equal(renders, 1, 'debe re-renderizar para que se vea el cambio');
});

/* ------------------------------------------------------------------ C.4 */
await test('C.4 el buscador encuentra semanas fuera de la página visible', async () => {
    const weeks = {};
    for (let n = 1; n <= 25; n++) {
        weeks[`w${n}`] = {
            week: { week_id: `w${n}`, week_number: n, source: 'Manual', notes: n === 1 ? 'beta especial' : 'nota común' },
            modified_at: utils.isoNow(),
            sessions: []
        };
    }
    setDb({ schema_version: DB_SCHEMA_VERSION, modified_at: utils.isoNow(), seasons: {}, weeks });
    setState({ ...getState(), view: 'planes', planesPage: 0, planesQuery: '', modal: null, setModal: null });
    ui._lastRenderKey = null;
    ui._lastBaseKey = null;
    await ui.render();
    assert.ok(app.innerHTML.includes('<h3>Semana 25</h3>'), 'la página 1 muestra las 25 semanas ordenadas');
    assert.ok(!app.innerHTML.includes('<h3>Semana 1</h3>'), 'la semana 1 está fuera de la página visible');

    ui.setListQuery('planesQuery', 'beta especial', 'filterPlanes');
    await sleep(220);
    assert.equal(getState().planesQuery, 'beta especial', 'la query debe guardarse en el estado');
    assert.ok(app.innerHTML.includes('<h3>Semana 1</h3>'), 'debe encontrar la semana aunque no estuviera renderizada');
    assert.ok(!app.innerHTML.includes('<h3>Semana 25</h3>'), 'las que no coinciden deben salir');
    assert.ok(app.innerHTML.includes('1 de 25 semanas coinciden'), 'el contador debe reflejar el filtro');
});

/* ------------------------------------------------------------------ C.6 */
await test('C.6 toggleTheme repinta la vista', async () => {
    ui.bindDelegated();
    const click = handlers.get('click');
    assert.ok(click, 'debe existir el listener de click');
    const origRender = ui.render;
    let renders = 0;
    ui.render = async () => { renders += 1; };
    const target = { getAttribute: (n) => (n === 'data-action' ? 'toggleTheme' : null) };
    target.closest = (sel) => (sel === '[data-action]' ? target : null);
    try {
        await click({ target });
    } finally {
        ui.render = origRender;
    }
    assert.equal(document.body.className, 'light', 'el tema debe alternar');
    assert.equal(renders, 1, 'debe repintar para actualizar el icono 🌙/☀️');
});

console.log(`Correcciones de UI: ${passed}/7 superados`);

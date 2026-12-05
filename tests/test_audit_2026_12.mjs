/**
 * ============================================================================
 * REGRESIONES — AUDITORÍA 2026-12 (docs/AUDITORIA-2026-12.md)
 * ============================================================================
 * F-1  utils.js: el timer del debounce descartaba el cambio si la escritura
 *      fallaba (cuota llena) → pérdida silenciosa al cerrar la app.
 * F-2  logic.js: updateSet/addSet mutaban sesiones completadas (invariante
 *      T-11) falseando e1RM, récords y adherencia.
 * F-3  merge.js: la rama sin conflictos de startDataMerge ignoraba el retorno
 *      de utils.save → tosteaba éxito aunque la escritura hubiera fallado.
 * F-4  validate.js/merge.js: una sesión importada sin modified_at se estampaba
 *      con "ahora" y ganaba el last-write-wins contra ediciones locales.
 */
import assert from 'node:assert/strict';

const storage = Object.create(null);
let failWrites = false;
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => {
        if (failWrites) {
            const err = new Error('The quota has been exceeded.');
            err.name = 'QuotaExceededError';
            throw err;
        }
        storage[key] = String(value);
    },
    removeItem: (key) => { delete storage[key]; }
};
globalThis.document = {
    body: { className: 'dark' },
    getElementById: () => null,
    querySelector: () => null,
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { utils } = await import(moduleUrl('utils.js'));
const { logic } = await import(moduleUrl('logic.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { validate } = await import(moduleUrl('validate.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));
const { STORE_KEY, DB_SCHEMA_VERSION } = await import(moduleUrl('config.js'));
const { mergeEngine } = await import(moduleUrl('merge.js'));

const originalRender = ui.render;
const originalToast = ui.toast;
ui.render = async () => {};
ui.toast = () => {};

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

const quiet = async (fn) => {
    const { warn, error, log } = console;
    console.warn = () => {};
    console.error = () => {};
    try { return await fn(); } finally { console.warn = warn; console.error = error; console.log = log; }
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const clearStorage = () => { for (const k of Object.keys(storage)) delete storage[k]; };

const emptyDb = (weeks = {}) => ({
    schema_version: DB_SCHEMA_VERSION,
    weeks,
    seasons: {},
    modified_at: utils.isoNow()
});

// Sesión con un ejercicio y una serie registrada (fixture de test_session_lock).
const makeDb = (sessionStatus) => ({
    schema_version: DB_SCHEMA_VERSION,
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1 },
            sessions: [{
                session_id: 's1',
                title: 'Sesión de prueba',
                session_completion: {
                    status: sessionStatus,
                    started_at: null,
                    completed_at: sessionStatus === 'completed' ? '2026-10-20T10:00:00Z' : null
                },
                exercises: [{
                    exercise_id: 'e1',
                    name: 'Press banca',
                    machine_name: 'General',
                    baseline: { planned_sets: 3, planned_reps: 8, planned_load: 80 },
                    execution: { sets: [{ reps: 5, load: 80, rir: 2, rir_is_open_ended: false, notes: '' }] },
                    completion: { status: sessionStatus === 'completed' ? 'completed' : 'pending', completed_at: null },
                    notes: '',
                    modified_at: '2026-10-20T10:00:00Z'
                }]
            }]
        }
    },
    seasons: {},
    modified_at: '2026-10-20T10:00:00Z'
});

try {
    console.log('--- Auditoría 2026-12: regresiones F-1..F-4 ---');

    /* ---------------------------------------------------------------- F-1 */
    await test('F-1 el timer del debounce recola el cambio si la escritura falla', async () => {
        clearStorage();
        failWrites = true;
        utils.save(emptyDb({ w1: { week: { week_id: 'w1', week_number: 1 }, sessions: [] } }));
        await quiet(() => sleep(650)); // SAVE_DEBOUNCE_MS = 400 → el timer dispara y falla
        assert.equal(storage[STORE_KEY], undefined, 'con cuota llena no debe persistirse nada');
        failWrites = false;
        const ok = utils.flushSave();
        assert.equal(ok, true, 'flushSave debe conseguir volcar lo recola');
        assert.ok(storage[STORE_KEY], 'el cambio recola debe persistirse');
        assert.ok(JSON.parse(storage[STORE_KEY]).weeks.w1, 'debe ser el cambio original, no vacío');
    });

    /* ---------------------------------------------------------------- F-2 */
    await test('F-2 updateSet no muta una sesión completada', async () => {
        setDb(makeDb('completed'));
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', view: 'exercise' });
        await quiet(() => logic.updateSet('w1', 's1', 'e1', 0, { reps: 99, load: 200 }));
        const set = getDb().weeks.w1.sessions[0].exercises[0].execution.sets[0];
        assert.equal(set.reps, 5, 'reps no debe cambiar en una sesión completada');
        assert.equal(set.load, 80, 'load no debe cambiar en una sesión completada');
    });

    await test('F-2 addSet no añade series a una sesión completada', async () => {
        setDb(makeDb('completed'));
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', view: 'exercise' });
        await quiet(() => logic.addSet('w1', 's1', 'e1'));
        assert.equal(getDb().weeks.w1.sessions[0].exercises[0].execution.sets.length, 1,
            'no debe añadir series en una sesión completada');
    });

    await test('F-2 control: updateSet sigue funcionando en sesión en curso', async () => {
        setDb(makeDb('in_progress'));
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', view: 'exercise' });
        await quiet(() => logic.updateSet('w1', 's1', 'e1', 0, { reps: 7 }));
        assert.equal(getDb().weeks.w1.sessions[0].exercises[0].execution.sets[0].reps, 7,
            'una sesión en curso debe poder editarse');
    });

    /* ---------------------------------------------------------------- F-3 */
    await test('F-3 startDataMerge avisa si el guardado falla (no anuncia éxito)', async () => {
        clearStorage();
        setDb(emptyDb({ w_local: { week: { week_id: 'w_local', week_number: 1 }, sessions: [] } }));
        const imported = { weeks: { w_new: { week: { week_id: 'w_new', week_number: 2 }, sessions: [] } } };
        const toasts = [];
        failWrites = true;
        await quiet(() => mergeEngine.startDataMerge(imported, { goHome: async () => {} }, (m) => toasts.push(m)));
        assert.ok(toasts.some(t => String(t).includes('⚠️')), 'debe avisar de que no se pudo guardar');
        assert.ok(!toasts.some(t => String(t).includes('✓')), 'no debe anunciar éxito');
        assert.equal(storage[STORE_KEY], undefined, 'nada debe quedar persistido');

        // Control: con almacenamiento sano la misma fusión sí anuncia éxito.
        setDb(emptyDb({ w_local: { week: { week_id: 'w_local', week_number: 1 }, sessions: [] } }));
        const toasts2 = [];
        failWrites = false;
        await quiet(() => mergeEngine.startDataMerge(imported, { goHome: async () => {} }, (m) => toasts2.push(m)));
        assert.ok(toasts2.some(t => String(t).includes('✓')), 'con guardado sano debe anunciar éxito');
        assert.ok(storage[STORE_KEY], 'la fusión debe quedar persistida');
    });

    /* ---------------------------------------------------------------- F-4 */
    await test('F-4 validate.json no estampa "ahora" en sesiones sin modified_at', async () => {
        const payload = JSON.stringify({
            week_ref: { week_id: 'w_x', week_number: 5 },
            sessions: [{ session_id: 's_x', title: 'Importada', exercises: [] }]
        });
        const clean = await validate.json(payload);
        assert.equal(clean.sessions[0].modified_at, null,
            'sin timestamp no debe estamparse la hora actual (ganaría el LWW)');

        const withTs = JSON.stringify({
            week_ref: { week_id: 'w_x', week_number: 5 },
            sessions: [{ session_id: 's_x', title: 'Importada', modified_at: '2020-01-01T00:00:00.000Z', exercises: [] }]
        });
        const clean2 = await validate.json(withTs);
        assert.equal(clean2.sessions[0].modified_at, '2020-01-01T00:00:00.000Z',
            'un timestamp válido debe conservarse tal cual');
    });

    await test('F-4 pickLatest: sin timestamp válido el lado se considera perdido', async () => {
        const older = { modified_at: '2020-01-01T00:00:00.000Z' };
        const newer = { modified_at: utils.isoNow() };
        assert.equal(mergeEngine.pickLatest(older, { modified_at: null }), older,
            'incoming sin timestamp no debe pisar al local con timestamp');
        assert.equal(mergeEngine.pickLatest({ modified_at: null }, older), older,
            'local sin timestamp cede ante incoming con timestamp');
        assert.equal(mergeEngine.pickLatest({ modified_at: null }, { modified_at: null }), null,
            'sin timestamps en ambos lados no hay ganador LWW');
        assert.equal(mergeEngine.pickLatest(older, newer), newer);
        assert.equal(mergeEngine.pickLatest(newer, older), newer);
    });
} finally {
    ui.render = originalRender;
    ui.toast = originalToast;
}

console.log(`Auditoría 2026-12: ${passed} regresiones superadas`);
// Fase 5 (revisión): integridad de datos.
// Regresiones de los bugs de pérdida de datos encontrados en la revisión:
//   B.1 merge/finishConflict usan la referencia en memoria y vuelcan el debounce
//   B.2 backup.restore() crea copia previa
//   B.3 confirmImportPreview no consume el payload si la importación falla
//   B.4 closeModal descarta la cola de conflictos
//   B.5 backupJSON: prototype pollution + semanas descartadas sin avisar
//   B.6 flushSave recola el cambio si la escritura falla
//   B.7 el backup final de pagehide se escribe de forma síncrona
import assert from 'node:assert/strict';

let writes = [];
let failWrites = false;
const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => {
        if (failWrites) { const err = new Error('QuotaExceededError'); err.name = 'QuotaExceededError'; throw err; }
        storage[key] = String(value);
        writes.push(key);
    } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => { Object.keys(storage).forEach((key) => delete storage[key]); writes = []; } }
});
globalThis.localStorage = storage;

const element = (extra = {}) => ({
    innerHTML: '',
    innerText: '',
    value: '',
    classList: { add: () => {}, remove: () => {} },
    ...extra
});
const overrides = {
    jsonInput: element(),
    backupJsonInput: element(),
    toast: element(),
    app: element()
};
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
const { utils } = await import(moduleUrl('utils.js'));
const { validate } = await import(moduleUrl('validate.js'));
const { backup } = await import(moduleUrl('backup.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { logic } = await import(moduleUrl('logic.js'));
const { mergeEngine } = await import(moduleUrl('merge.js'));
const { getState, setState, setDb, getDb } = await import(moduleUrl('data.js'));
const { STORE_KEY, BACKUP_PREFIX, DB_SCHEMA_VERSION, ID_PATTERN } = await import(moduleUrl('config.js'));

const backupKeys = () => Object.keys(storage).filter(k => k.startsWith(BACKUP_PREFIX));
const mainWriteCount = () => writes.filter(k => k === STORE_KEY).length;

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

// Ejecuta `fn` silenciando los console.warn/error que la app emite a propósito.
const quiet = async (fn) => {
    const { warn, error } = console;
    console.warn = () => {};
    console.error = () => {};
    try { return await fn(); } finally { console.warn = warn; console.error = error; }
};

const emptyDb = (weeks = {}) => ({
    schema_version: DB_SCHEMA_VERSION,
    weeks,
    seasons: {},
    modified_at: utils.isoNow()
});

console.log('--- Fase 5: integridad de datos ---');

/* ------------------------------------------------------------------ B.6 */
await test('B.6 flushSave recola el cambio si la escritura falla', async () => {
    storage.clear();
    failWrites = true;
    let result;
    await quiet(async () => {
        utils.save({ schema_version: 0, weeks: { w1: { week: { week_id: 'w1' }, sessions: [] } } });
        result = utils.flushSave();
    });
    failWrites = false;
    assert.equal(result, false, 'la escritura debe reportar fallo');
    assert.equal(utils.flushSave(), true, 'el cambio recolado debe escribirse después');
    assert.equal(mainWriteCount(), 1);
    assert.ok(JSON.parse(storage[STORE_KEY]).weeks.w1, 'el dato no puede perderse');
});

/* ------------------------------------------------------------------ B.7 */
await test('B.7 el backup final se pide en modo síncrono', async () => {
    storage.clear();
    const seen = [];
    utils.save({ schema_version: 0, weeks: {} }, (opts) => { seen.push(opts); });
    utils.flushSave({ final: true });
    assert.equal(seen.length, 1, 'flushSave({final}) debe disparar el backup');
    assert.deepEqual(seen[0], { sync: true }, 'el backup final debe ser síncrono (pagehide)');
    utils.flushSave({ final: true });
    assert.equal(seen.length, 1, 'el backup no se repite');
});

/* ------------------------------------------------------------------ B.5 */
await test('B.5 week_id __proto__ no contamina el prototipo de weeks', async () => {
    const clean = await quiet(() => validate.backupJSON(JSON.stringify({
        backup_meta: { date: '2026-08-15', version: '1' },
        data: {
            weeks: {
                evil: { week: { week_id: '__proto__', week_number: 1 }, sessions: [] },
                good: { week: { week_id: 'good', week_number: 2 }, sessions: [] }
            }
        }
    })));
    assert.ok(clean.weeks.good, 'la semana válida debe entrar');
    assert.equal(Object.getPrototypeOf(clean.weeks), Object.prototype, 'weeks conserva su prototipo');
    assert.equal(clean.weeks.sessions, undefined, 'weeks.sessions no debe resolverse por prototipo');
    assert.equal(clean.weeks.evil, undefined, 'la semana maliciosa no debe entrar');
    assert.equal(clean.skipped_weeks, 1, 'la descarte debe contarse');
});

await test('B.5 backup cuya única semana es __proto__ se rechaza entero', async () => {
    await quiet(() => assert.rejects(
        () => validate.backupJSON(JSON.stringify({
            backup_meta: { date: '2026-08-15', version: '1' },
            data: { weeks: { evil: { week: { week_id: '__proto__', week_number: 1 }, sessions: [] } } }
        })),
        /Ninguna semana del backup es válida/
    ));
});

await test('B.5 backup sin ninguna semana válida se rechaza en vez de vaciar la BD', async () => {
    await quiet(() => assert.rejects(
        () => validate.backupJSON(JSON.stringify({
            backup_meta: { date: '2026-08-15', version: '1' },
            data: { weeks: { a: null, b: null } }
        })),
        /Ninguna semana del backup es válida/
    ));
});

await test('B.5 skipped_weeks llega a 0 cuando todo es válido', async () => {
    const clean = await validate.backupJSON(JSON.stringify({
        backup_meta: { date: '2026-08-15', version: '1' },
        data: { weeks: { w_ok: { week: { week_id: 'w_ok', week_number: 1 }, sessions: [] } } }
    }));
    assert.equal(clean.skipped_weeks, 0);
    assert.ok(clean.weeks.w_ok);
});

/* ------------------------------------------------------------------ B.1 */
await test('B.1 la fusión parte de la BD en memoria y vuelca el debounce', async () => {
    storage.clear();
    const memDb = emptyDb({ w_mem: { week: { week_id: 'w_mem', week_number: 1 }, sessions: [] } });
    setDb(memDb);
    utils.save(memDb);
    // localStorage queda atrás: simula el debounce aún sin volcar.
    storage[STORE_KEY] = JSON.stringify(emptyDb());

    await mergeEngine.startDataMerge(
        { weeks: { w_new: { week: { week_id: 'w_new', week_number: 2 }, sessions: [] } } },
        { goHome: async () => {} },
        () => {}
    );
    const db = getDb();
    assert.ok(db.weeks.w_mem, 'los cambios en memoria no deben perderse por la fusión');
    assert.ok(db.weeks.w_new, 'la semana importada debe entrar');
    assert.ok(JSON.parse(storage[STORE_KEY]).weeks.w_mem, 'la fusión debe dejar todo persistido');
});

/* ------------------------------------------------------------------ B.2 */
await test('B.2 restore crea una copia previa que permite volver atrás', async () => {
    storage.clear();
    const currentWeeks = { w_current: { week: { week_id: 'w_current', week_number: 1 }, sessions: [] } };
    setDb(emptyDb(currentWeeks));
    utils.save(getDb(), null, true);

    const oldTs = '2026-01-01T00:00:00.000Z';
    storage[`${BACKUP_PREFIX}${oldTs}`] = JSON.stringify(emptyDb({ w_old: { week: { week_id: 'w_old', week_number: 9 }, sessions: [] } }));

    const ok = await backup.restore(oldTs, { goHome: async () => {} }, () => {});
    assert.equal(ok, true);
    assert.ok(getDb().weeks.w_old, 'la BD debe quedar con el backup restaurado');
    assert.ok(!getDb().weeks.w_current, 'el restore reemplaza la BD');

    const previous = backupKeys()
        .filter(k => k !== `${BACKUP_PREFIX}${oldTs}`)
        .map(k => JSON.parse(storage[k]))
        .find(d => d.weeks && d.weeks.w_current);
    assert.ok(previous, 'debe existir una copia del estado previo al restore');
});

/* ------------------------------------------------------------------ B.3 */
await test('B.3 si la importación falla, la previsualización se recupera', async () => {
    storage.clear();
    setDb(emptyDb());
    overrides.jsonInput.value = JSON.stringify({
        week_ref: { week_id: 'w_preview', week_number: 4, source: 'Manual' },
        sessions: []
    });
    await actions.doImport();
    assert.equal(getState().modal, 'import_preview');

    let calls = 0;
    const original = logic.createWeekFromImport;
    logic.createWeekFromImport = async () => { calls += 1; throw new Error('fallo simulado'); };
    try {
        await quiet(() => actions.confirmImportPreview());
        assert.equal(calls, 1);
        assert.equal(getState().modal, 'import_preview', 'el modal debe volver si falla');
        assert.ok(getState().importPreview, 'la previsualización no debe perderse');

        await quiet(() => actions.confirmImportPreview());
        assert.equal(calls, 2, 'el payload no debe consumirse antes del éxito');
    } finally {
        logic.createWeekFromImport = original;
    }
});

/* ------------------------------------------------------------------ B.4 */
await test('B.4 closeModal descarta la cola de conflictos y el merge pendiente', async () => {
    setState({
        ...getState(),
        modal: 'conflict',
        conflictQueue: [{ type: 'session' }],
        currentConflictIndex: 1,
        pendingMergeData: { w1: {} },
        pendingMergeSeasons: { s1: {} }
    });
    await actions.closeModal();
    const state = getState();
    assert.equal(state.modal, null);
    assert.deepEqual(state.conflictQueue, [], 'la cola no debe quedar colgando');
    assert.equal(state.currentConflictIndex, 0);
    assert.equal(state.pendingMergeData, null);
    assert.equal(state.pendingMergeSeasons, null);
});

/* ------------------------------------------------------------------ P1-2 */
await test('P1-2 restore replace no anuncia éxito si utils.save falla', async () => {
    storage.clear();
    failWrites = false;
    utils.flushSave();
    const current = emptyDb({ w_old: { week: { week_id: 'w_old', week_number: 1 }, sessions: [] } });
    utils.save(current, null, true);
    setDb(utils.load());

    overrides.backupJsonInput.value = JSON.stringify({
        backup_meta: { date: '2026-10-20', version: '1' },
        data: { weeks: { w_new: { week: { week_id: 'w_new', week_number: 2 }, sessions: [] } } }
    });

    const { ui } = await import(moduleUrl('ui.js'));
    const originalConfirm = ui.confirm;
    const originalToast = ui.toast;
    const originalGoHome = actions.goHome;
    const toasts = [];
    let wentHome = false;
    ui.confirm = async () => true;
    ui.toast = (msg) => toasts.push(String(msg));
    actions.goHome = async () => { wentHome = true; };
    failWrites = true;
    try {
        await quiet(() => actions.restoreFromBackupJSON('replace'));
    } finally {
        failWrites = false;
        ui.confirm = originalConfirm;
        ui.toast = originalToast;
        actions.goHome = originalGoHome;
    }

    assert.ok(getDb().weeks.w_old, 'la BD actual debe conservarse');
    assert.equal(getDb().weeks.w_new, undefined, 'el backup no debe darse por cargado');
    assert.equal(wentHome, false, 'no debe navegar como si hubiera funcionado');
    assert.ok(!toasts.some(msg => /reemplazada/i.test(msg)), 'no debe anunciar éxito');
    assert.ok(toasts.some(msg => /almacenamiento|cuota/i.test(msg)), 'debe avisar del fallo de escritura');
    utils.flushSave();
});

/* ------------------------------------------------------------------ P1-3 */
await test('P1-3 cerrar conflictos no pierde la fusión si el guardado falla', async () => {
    storage.clear();
    failWrites = false;
    utils.flushSave();
    setDb(emptyDb({ w_old: { week: { week_id: 'w_old', week_number: 1 }, sessions: [] } }));
    utils.save(getDb(), null, true);

    setState({
        ...getState(),
        modal: 'conflict',
        conflictQueue: [{ type: 'session', weekId: 'w_new', sessionId: 's1' }],
        currentConflictIndex: 0,
        pendingMergeData: { w_new: { week: { week_id: 'w_new', week_number: 2 }, sessions: [] } },
        pendingMergeSeasons: {}
    });

    const { ui } = await import(moduleUrl('ui.js'));
    const originalToast = ui.toast;
    const originalGoHome = actions.goHome;
    const toasts = [];
    let wentHome = false;
    ui.toast = (msg) => toasts.push(String(msg));
    actions.goHome = async () => { wentHome = true; };

    failWrites = true;
    try {
        await quiet(() => actions.finishConflictResolution());
    } finally {
        failWrites = false;
        ui.toast = originalToast;
        actions.goHome = originalGoHome;
    }

    assert.equal(getDb().weeks.w_new, undefined, 'la fusión no debe aplicarse en memoria');
    assert.ok(getState().pendingMergeData, 'la cola pendiente debe conservarse para reintentar');
    assert.equal(getState().conflictQueue.length, 1);
    assert.equal(wentHome, false);
    assert.ok(!toasts.some(msg => /Fusión completada/i.test(msg)), 'no debe anunciar éxito');
    assert.ok(toasts.some(msg => /almacenamiento|cuota/i.test(msg)), 'debe avisar del fallo');

    // Reintento con almacenamiento disponible: ahora sí debe cerrar.
    actions.goHome = async () => { wentHome = true; };
    try {
        await actions.finishConflictResolution();
    } finally {
        actions.goHome = originalGoHome;
    }
    assert.ok(getDb().weeks.w_new, 'el reintento debe aplicar la fusión');
    assert.equal(getState().conflictQueue.length, 0);
    assert.equal(wentHome, true);
    utils.flushSave();
});

/* ------------------------------------------------------------------ P3-7 */
await test('P3-7 la copia de conflicto usa un ID válido y sobrevive a reimportar', async () => {
    storage.clear();
    failWrites = false;
    utils.flushSave();
    setDb(emptyDb());

    const incoming = {
        session_id: 's_original',
        title: 'Día original',
        goal_summary: '',
        session_completion: { status: 'pending', started_at: null, completed_at: null },
        scheduled_date: null,
        exercises: [],
        modified_at: '2026-10-20T10:00:00Z'
    };
    const week = { week: { week_id: 'w_new', week_number: 2 }, sessions: [incoming] };
    setState({
        ...getState(),
        modal: 'conflict',
        conflictQueue: [{ weekId: 'w_new', sessionId: 's_original', incoming }],
        currentConflictIndex: 0,
        pendingMergeData: { w_new: week },
        pendingMergeSeasons: {}
    });

    const { ui } = await import(moduleUrl('ui.js'));
    const originalToast = ui.toast;
    const originalGoHome = actions.goHome;
    ui.toast = () => {};
    actions.goHome = async () => {};
    try {
        await actions.resolveConflictChoice('both');
    } finally {
        ui.toast = originalToast;
        actions.goHome = originalGoHome;
    }

    const savedWeek = getDb().weeks.w_new;
    assert.ok(savedWeek);
    assert.equal(savedWeek.sessions.length, 2);
    const copy = savedWeek.sessions.find((session) => session.session_id !== 's_original');
    assert.ok(copy, 'debe existir la copia');
    assert.match(copy.session_id, ID_PATTERN, 'el session_id debe cumplir ID_PATTERN');
    assert.match(copy.title, /\(Importada\)$/);

    const clean = validate.json(JSON.stringify({
        week: savedWeek.week,
        sessions: savedWeek.sessions,
        schema_version: 1
    }));
    assert.equal(clean.sessions.length, 2);
    assert.equal(clean.sessions.some((session) => session.session_id === copy.session_id), true, 'el UUID debe conservarse al reimportar');
    utils.flushSave();
});

/* ------------------------------------------------------------------ extra */
await test('writeNow no debe romper el test anterior (storage operativo)', () => {
    failWrites = false;
    utils.save(emptyDb({ w_final: { week: { week_id: 'w_final' }, sessions: [] } }), null, true);
    assert.equal(mainWriteCount() >= 1, true);
});

console.log(`Integridad de datos: ${passed}/14 superados`);

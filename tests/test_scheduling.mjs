// F6: agenda local, idempotente y sin mover fechas existentes.
import assert from 'node:assert/strict';

const { scheduling } = await import(new URL('../www/js/scheduling.js', import.meta.url).href);

const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => { storage[key] = String(value); } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => Object.keys(storage).forEach((key) => delete storage[key]) }
});
globalThis.localStorage = storage;
const app = { innerHTML: '' };
const elements = { jsonInput: { value: '' } };
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => (id === 'app' ? app : (elements[id] || null)),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { actions } = await import(moduleUrl('actions.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));
const { utils } = await import(moduleUrl('utils.js'));

let passed = 0;
const test = (name, fn) => {
    try {
        fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

const session = (id, scheduled = null, status = 'pending', completed = null) => ({
    session_id: id,
    title: id,
    scheduled_date: scheduled,
    session_completion: { status, completed_at: completed }
});
const today = scheduling.today(new Date(2026, 9, 23, 12));
const fixed = { now: new Date(2026, 9, 23, 12) };

const emptyDb = () => ({
    schema_version: 4,
    modified_at: '2026-10-23T00:00:00.000Z',
    catalogs: { exercises: {}, machines: {} },
    seasons: {},
    weeks: {}
});
const resetDb = () => {
    setDb(emptyDb());
    setState({ ...getState(), view: 'home', modal: null, importPreview: null, importSessionPreview: null, activeWeekId: null, activeSessionId: null });
};
const weekPayload = (id, sessions) => ({
    week: { week_id: id, week_number: 1, source: 'Test' },
    sessions: sessions.map(item => ({
        session_id: item.id,
        title: item.id,
        scheduled_date: item.date || null,
        session_completion: { status: 'pending', started_at: null, completed_at: null },
        exercises: []
    }))
});
const importWeek = async (payload) => {
    elements.jsonInput.value = JSON.stringify(payload);
    await actions.doImport();
};

console.log('--- F6: agenda automática ---');

test('tres pendientes sin fecha usan hoy y cadencia 2', () => {
    const result = scheduling.scheduleSessions([session('a'), session('b'), session('c')], fixed);
    assert.deepEqual(result.map(s => s.scheduled_date), ['2026-10-23', '2026-10-25', '2026-10-27']);
});

test('cinco sesiones usan cadencia 1 por defecto', () => {
    const result = scheduling.scheduleSessions(['a', 'b', 'c', 'd', 'e'].map(id => session(id)), fixed);
    assert.deepEqual(result.map(s => s.scheduled_date), ['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27']);
});

test('acepta fecha de inicio y cadencia explícitas', () => {
    const result = scheduling.scheduleSessions([session('a'), session('b')], { ...fixed, startDate: '2026-11-30', cadenceDays: 3 });
    assert.deepEqual(result.map(s => s.scheduled_date), ['2026-11-30', '2026-12-03']);
});

test('no mueve fechas existentes y sólo rellena huecos', () => {
    const input = [session('a', '2026-12-01'), session('b'), session('c', '2026-12-10'), session('d')];
    const result = scheduling.scheduleSessions(input, fixed);
    assert.deepEqual(result.map(s => s.scheduled_date), ['2026-12-01', '2026-10-23', '2026-12-10', '2026-10-25']);
});

test('completada sin fecha usa el día local de completed_at', () => {
    const completed = new Date(2026, 8, 3, 23, 30).toISOString();
    const result = scheduling.scheduleSessions([session('a', null, 'completed', completed)], fixed);
    assert.equal(result[0].scheduled_date, '2026-09-03');
});

test('completada sin completed_at usa hoy y nunca una fecha futura', () => {
    const future = new Date(2026, 9, 30, 10).toISOString();
    const result = scheduling.scheduleSessions([
        session('no-date', null, 'completed', null),
        session('future', null, 'completed', future)
    ], fixed);
    assert.deepEqual(result.map(s => s.scheduled_date), [today, today]);
});

test('completada con fecha existente la conserva', () => {
    const result = scheduling.scheduleSessions([session('a', '2026-01-02', 'completed', '2026-01-03T10:00:00')], fixed);
    assert.equal(result[0].scheduled_date, '2026-01-02');
});

test('es idempotente', () => {
    const once = scheduling.scheduleSessions([session('a'), session('b'), session('c')], fixed);
    const twice = scheduling.scheduleSessions(once, fixed);
    assert.deepEqual(twice.map(s => s.scheduled_date), once.map(s => s.scheduled_date));
});

test('cambia de año y de mes con aritmética local', () => {
    const result = scheduling.scheduleSessions([session('a'), session('b'), session('c')], { ...fixed, startDate: '2026-12-31', cadenceDays: 2 });
    assert.deepEqual(result.map(s => s.scheduled_date), ['2026-12-31', '2027-01-02', '2027-01-04']);
});

test('atraviesa el cambio de horario sin saltos de día', () => {
    const result = scheduling.scheduleSessions(['a', 'b', 'c', 'd'].map(id => session(id)), { ...fixed, startDate: '2026-03-28', cadenceDays: 1 });
    assert.deepEqual(result.map(s => s.scheduled_date), ['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
});

test('una fecha inválida se trata como hueco', () => {
    const result = scheduling.scheduleSessions([session('a', '2026-02-31'), session('b')], fixed);
    assert.deepEqual(result.map(s => s.scheduled_date), ['2026-10-23', '2026-10-25']);
});

test('no muta las sesiones de entrada y preview informa conservadas', () => {
    const input = [session('a', '2026-12-01'), session('b'), session('c')];
    const snapshot = JSON.stringify(input);
    const preview = scheduling.preview(input, fixed);
    assert.equal(JSON.stringify(input), snapshot);
    assert.equal(preview.preservedCount, 1);
    assert.equal(preview.assignedCount, 2);
    assert.deepEqual(preview.rows.map(row => row.date), ['2026-12-01', '2026-10-23', '2026-10-25']);
    assert.equal(preview.rows[0].preserved, true);
});

const testAsync = async (name, fn) => {
    try {
        await fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

await testAsync('el preview de semana programa sólo huecos y recalcula al cambiar inicio/cadencia', async () => {
    resetDb();
    await importWeek(weekPayload('w_sched', [{ id: 'a' }, { id: 'b' }, { id: 'c' }]));
    let state = getState();
    assert.equal(state.modal, 'import_preview');
    assert.equal(state.importPreview.schedule.enabled, true);
    assert.equal(state.importPreview.schedule.rows.length, 3);

    await actions.updateImportScheduleField('startDate', '2026-11-01');
    await actions.updateImportScheduleField('cadenceDays', '1');
    state = getState();
    assert.deepEqual(state.importPreview.schedule.rows.map(row => row.date), ['2026-11-01', '2026-11-02', '2026-11-03']);

    await actions.confirmImportPreview();
    const week = getDb().weeks.w_sched;
    assert.deepEqual(week.sessions.map(item => item.scheduled_date), ['2026-11-01', '2026-11-02', '2026-11-03']);
});

await testAsync('el preview conserva fechas existentes y no las mueve al confirmar', async () => {
    resetDb();
    await importWeek(weekPayload('w_keep', [{ id: 'a', date: '2026-12-01' }, { id: 'b' }, { id: 'c' }]));
    const state = getState();
    assert.equal(state.importPreview.schedule.preservedCount, 1);
    assert.equal(state.importPreview.schedule.rows[0].date, '2026-12-01');
    await actions.updateImportScheduleField('startDate', '2026-11-01');
    await actions.updateImportScheduleField('cadenceDays', '1');
    await actions.confirmImportPreview();
    const week = getDb().weeks.w_keep;
    assert.deepEqual(week.sessions.map(item => item.scheduled_date), ['2026-12-01', '2026-11-01', '2026-11-02']);
});

await testAsync('desactivar la agenda no asigna ninguna fecha', async () => {
    resetDb();
    await importWeek(weekPayload('w_off', [{ id: 'a' }, { id: 'b' }]));
    await actions.updateImportScheduleField('enabled', false);
    assert.equal(getState().importPreview.schedule.enabled, false);
    await actions.confirmImportPreview();
    const week = getDb().weeks.w_off;
    assert.deepEqual(week.sessions.map(item => item.scheduled_date), [null, null]);
});

await testAsync('editar la fecha usa la sesión destino y una fecha vacía la borra', async () => {
    resetDb();
    setDb({
        ...emptyDb(),
        weeks: {
            w1: {
                week: { week_id: 'w1', week_number: 1, source: 'Manual' },
                sessions: [session('s1', '2026-10-01'), session('s2', '2026-10-02')]
            }
        }
    });
    setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1' });
    await actions.updateScheduledDate('2026-12-24', 'w1', 's2');
    assert.equal(getDb().weeks.w1.sessions.find(item => item.session_id === 's2').scheduled_date, '2026-12-24');
    assert.equal(getDb().weeks.w1.sessions.find(item => item.session_id === 's1').scheduled_date, '2026-10-01');
    await actions.updateScheduledDate('', 'w1', 's2');
    assert.equal(getDb().weeks.w1.sessions.find(item => item.session_id === 's2').scheduled_date, null);
});

utils.flushSave();
console.log(`Agenda automática: ${passed}/16 superados`);

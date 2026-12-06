// F4: adherencia por claves, referencia histórica de intensidad, periodos,
// set_index, e1RM bruto y etiquetas visibles.
import assert from 'node:assert/strict';

const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => { storage[key] = String(value); } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => Object.keys(storage).forEach((key) => delete storage[key]) }
});
globalThis.localStorage = storage;

const app = { innerHTML: '' };
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => (id === 'app' ? app : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { analytics } = await import(moduleUrl('analytics.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { getState, setState } = await import(moduleUrl('data.js'));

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

const today = (() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
})();

const set = (reps, load, rir = 2, setIndex = 0) => ({
    reps,
    load,
    rir,
    rir_is_open_ended: false,
    set_index: setIndex,
    notes: ''
});

const exercise = (sets, { id = 'press_pecho', machine = 'Hammer Strength' } = {}) => ({
    exercise_id: `${id}-hammer_strength`,
    canonical_exercise_id: id,
    name: 'Press de pecho',
    machine_name: machine,
    equipment_csv_name: machine,
    execution: { sets },
    completion: { status: 'completed', completed_at: null }
});

const session = ({
    id,
    scheduled = null,
    completed = null,
    status = completed ? 'completed' : 'pending',
    sets = [],
    exerciseOptions = {}
}) => ({
    session_id: id,
    title: id,
    scheduled_date: scheduled,
    session_completion: {
        status,
        started_at: completed,
        completed_at: completed
    },
    exercises: sets.length ? [exercise(sets, exerciseOptions)] : []
});

const makeDb = (sessions) => ({
    schema_version: 4,
    modified_at: '2026-10-23T00:00:00.000Z',
    catalogs: { exercises: {}, machines: {} },
    seasons: {},
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1 },
            sessions
        }
    }
});

const month = { start: '2026-08-01', end: '2026-08-31' };
const day = (value) => ({ start: value, end: value });

console.log('--- F4: estadísticas correctas ---');

await test('adherencia: planificada pendiente + completada sin plan = 0% y 1 no planificada', async () => {
    const db = makeDb([
        session({ id: 'pending', scheduled: '2026-08-01' }),
        session({ id: 'extra', completed: '2026-08-02T10:00:00' })
    ]);
    const metrics = analytics.summarize(db, null, analytics.allTimeBounds());
    assert.equal(metrics.adherence, 0);
    assert.equal(metrics.planned_sessions, 1);
    assert.equal(metrics.completed_sessions, 0);
    assert.equal(metrics.unplanned_completed_sessions, 1);
    assert.deepEqual(metrics.unplanned_completed_session_keys, ['w1:extra']);
});

await test('adherencia: la fecha de finalización no decide si una planificada está hecha', async () => {
    const db = makeDb([
        session({ id: 'planned', scheduled: '2026-08-01', completed: '2026-08-02T10:00:00' })
    ]);
    const metrics = analytics.summarize(db, null, day('2026-08-01'));
    assert.equal(metrics.adherence, 100);
    assert.equal(metrics.completed_sessions, 1);
    assert.equal(metrics.unplanned_completed_sessions, 0);
    assert.deepEqual(metrics.completed_planned_session_keys, ['w1:planned']);
});

await test('adherencia: completada fuera de la fecha planificada es no planificada', async () => {
    const db = makeDb([
        session({ id: 'late', scheduled: '2026-07-31', completed: '2026-08-01T10:00:00' })
    ]);
    const metrics = analytics.summarize(db, null, day('2026-08-01'));
    assert.equal(metrics.adherence, null);
    assert.equal(metrics.planned_sessions, 0);
    assert.equal(metrics.completed_sessions, 0);
    assert.equal(metrics.unplanned_completed_sessions, 1);
});

await test('adherencia: planificada pendiente = 0%, dos planificadas y una hecha = 50%', async () => {
    const pending = analytics.summarize(makeDb([
        session({ id: 'pending', scheduled: '2026-08-01' })
    ]), null, month);
    assert.equal(pending.adherence, 0);
    assert.equal(pending.completed_sessions, 0);

    const half = analytics.summarize(makeDb([
        session({ id: 'one', scheduled: '2026-08-01', completed: '2026-08-01T10:00:00' }),
        session({ id: 'two', scheduled: '2026-08-02' })
    ]), null, month);
    assert.equal(half.adherence, 50);
    assert.equal(half.completed_sessions, 1);
    assert.equal(half.planned_sessions, 2);
});

await test('adherencia: sin planificadas y una completada = sin porcentaje y 1 no planificada', async () => {
    const metrics = analytics.summarize(makeDb([
        session({ id: 'extra', completed: '2026-08-15T10:00:00' })
    ]), null, month);
    assert.equal(metrics.adherence, null);
    assert.equal(metrics.planned_sessions, 0);
    assert.equal(metrics.unplanned_completed_sessions, 1);
});

await test('intensidad: usa el último e1RM alto estrictamente anterior del histórico completo', async () => {
    const db = makeDb([
        session({ id: 'history', completed: '2026-07-01T10:00:00', sets: [set(5, 100, 2)] }),
        session({ id: 'current', completed: '2026-08-01T10:00:00', sets: [set(5, 80, 2)] })
    ]);
    const key = 'press_pecho-hammer_strength';
    const reference = analytics.intensityReferences(db, key, day('2026-08-01')).get('press_pecho-hammer_strength:w1:current');
    assert.equal(reference, analytics.estimateAdjusted1RM(100, 5, 2));
    const zones = analytics.intensityDistribution(db, key, day('2026-08-01'));
    assert.equal(zones.reduce((sum, zone) => sum + zone.reps, 0), 5);
    assert.equal(zones[1].reps, 5);
});

await test('intensidad: sin exposición previa no hay referencia ni 100% inventado', async () => {
    const db = makeDb([
        session({ id: 'current', completed: '2026-08-01T10:00:00', sets: [set(5, 80, 2)] })
    ]);
    const key = 'press_pecho-hammer_strength';
    assert.equal(analytics.intensityReferences(db, key, day('2026-08-01')).get('press_pecho-hammer_strength:w1:current'), null);
    assert.equal(analytics.intensityDistribution(db, key, day('2026-08-01')).reduce((sum, zone) => sum + zone.reps, 0), 0);
});

await test('last_30_days incluye hoy y 29 fechas naturales anteriores', async () => {
    const bounds = analytics.periodBounds('last_30_days', {}, new Date(2026, 2, 31, 12, 0, 0));
    assert.equal(bounds.start, '2026-03-02');
    assert.equal(bounds.end, '2026-03-31');
    const year = analytics.periodBounds('last_30_days', {}, new Date(2026, 0, 1, 12, 0, 0));
    assert.equal(year.start, '2025-12-03');
    assert.equal(year.end, '2026-01-01');
});

await test('sets recientes usan set_index y muestran e1RM bruto y ajustado', async () => {
    const db = makeDb([
        session({
            id: 'today',
            scheduled: today,
            completed: `${today}T10:00:00`,
            sets: [set(5, 80, 2, 0), set(5, 82.5, 1, 1)]
        })
    ]);
    const { setDb } = await import(moduleUrl('data.js'));
    setDb(db);
    const recent = analytics.getRecentSets('press_pecho-hammer_strength');
    assert.equal(recent.length, 2);
    assert.deepEqual(recent.map(item => item.set_index), [1, 0]);
    assert.equal(recent[0].estimated1RM, analytics.estimate1RM(82.5, 5));
    assert.equal(recent[0].adjusted1RM, analytics.estimateAdjusted1RM(82.5, 5, 1));

    setState({
        ...getState(),
        view: 'exercise_history',
        historyExercise: 'press_pecho-hammer_strength',
        recordsPage: 0,
        analyticsPeriod: 'last_30_days',
        analyticsExerciseKey: 'press_pecho-hammer_strength',
        analyticsObsPage: 0,
        modal: null
    });
    await ui.renderExerciseHistory();
    assert.ok(app.innerHTML.includes('e1RM bruto'));
    assert.ok(app.innerHTML.includes('e1RM ajustado'));
    assert.ok(app.innerHTML.includes('Press de pecho · Hammer Strength'));
    assert.ok(app.innerHTML.includes('<td>1</td>'));
    assert.ok(app.innerHTML.includes('<td>2</td>'));
});

await test('etiquetas: e1RM de referencia, adherencia al plan y variante de intensidad', async () => {
    const db = makeDb([
        session({
            id: 'today',
            scheduled: today,
            completed: `${today}T10:00:00`,
            sets: [set(5, 80, 2)]
        })
    ]);
    const { setDb } = await import(moduleUrl('data.js'));
    setDb(db);
    setState({
        ...getState(),
        view: 'analytics',
        analyticsPeriod: 'last_30_days',
        analyticsExerciseKey: 'press_pecho-hammer_strength',
        analyticsObsPage: 0,
        modal: null
    });
    await ui.renderAnalytics();
    assert.ok(app.innerHTML.includes('e1RM de referencia'));
    assert.ok(app.innerHTML.includes('Adherencia al plan'));
    assert.ok(app.innerHTML.includes('Press de pecho · Hammer Strength'));
    assert.ok(app.innerHTML.includes('referencia: último e1RM calculable'));
    assert.ok(app.innerHTML.includes('e1RM bruto'));
});

console.log(`Estadísticas correctas: ${passed}/10 superados`);

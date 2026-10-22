// Fase E: optimizaciones preventivas de rendimiento.
//   E.3 la caché de analítica no cambia el HTML y se invalida bien
//   E.4 getExerciseCardSummary equivale a getBest1RM + getExerciseHistory
//   E.5 normalizeEquipmentCsv usa el índice y conserva el comportamiento
import assert from 'node:assert/strict';

const app = { innerHTML: '' };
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
    getElementById: (id) => (id === 'app' ? app : null),
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { analytics } = await import(moduleUrl('analytics.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));
const { normalizeEquipmentCsv } = await import(moduleUrl('exerciseCatalog.js'));

const makeSet = (reps, load, rir, completedAt) => ({
    set_index: 1, reps, load, rir, rir_is_open_ended: false, notes: '', completed_at: completedAt
});

const makeExercise = (exerciseId, name, sets, completedAt) => ({
    exercise_id: exerciseId,
    name,
    machine_name: `${name} en polea`,
    equipment_csv_name: 'CABLE TOWER',
    recommendations: '',
    baseline: { set_plan: [] },
    override: null,
    execution: { sets },
    completion: { status: 'completed', completed_at: completedAt },
    notes: '',
    modified_at: completedAt
});

const makeSession = (sessionId, date, exercises) => ({
    session_id: sessionId,
    title: `Sesión ${sessionId}`,
    goal_summary: 'Fuerza',
    estimated_duration_min: 60,
    session_completion: { status: 'completed', started_at: `${date}T10:00:00.000Z`, completed_at: `${date}T11:00:00.000Z` },
    scheduled_date: null,
    session_notes: '',
    modified_at: `${date}T10:00:00.000Z`,
    exercises
});

const makeSeed = () => ({
    schema_version: 3,
    created_at: '2026-01-01T00:00:00.000Z',
    modified_at: '2026-09-01T00:00:00.000Z',
    seasons: {},
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1, source: 'LLM', notes: '', modified_at: '2026-01-01T00:00:00.000Z' },
            sessions: [
                makeSession('s1', '2026-08-01', [
                    makeExercise('press_pecho', 'Press de pecho', [
                        makeSet(8, 60, 2, '2026-08-01T10:30:00.000Z'),
                        makeSet(8, 60, 2, '2026-08-01T10:35:00.000Z'),
                        makeSet(8, 62.5, 1, '2026-08-01T10:40:00.000Z')
                    ], '2026-08-01T10:30:00.000Z'),
                    makeExercise('curl_martillo', 'Curl martillo', [
                        makeSet(8, 20, 2, '2026-08-01T10:45:00.000Z'),
                        makeSet(8, 20, 2, '2026-08-01T10:50:00.000Z'),
                        makeSet(8, 22.5, 2, '2026-08-01T10:55:00.000Z')
                    ], '2026-08-01T10:45:00.000Z')
                ]),
                makeSession('s2', '2026-08-08', [
                    makeExercise('press_pecho', 'Press de pecho', [
                        makeSet(8, 65, 2, '2026-08-08T10:30:00.000Z'),
                        makeSet(8, 65, 2, '2026-08-08T10:35:00.000Z'),
                        makeSet(8, 67.5, 1, '2026-08-08T10:40:00.000Z')
                    ], '2026-08-08T10:30:00.000Z'),
                    makeExercise('curl_martillo', 'Curl martillo', [
                        makeSet(8, 25, 2, '2026-08-08T10:45:00.000Z'),
                        makeSet(8, 25, 2, '2026-08-08T10:50:00.000Z'),
                        makeSet(8, 27.5, 2, `2026-08-08T10:55:00.000Z`)
                    ], '2026-08-08T10:45:00.000Z')
                ])
            ],
            generated_at: '2026-01-01T00:00:00.000Z',
            schema_version: 3
        }
    }
});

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

console.log('--- Fase E: rendimiento preventivo ---');

await test('E.4 getExerciseCardSummary equivale a getBest1RM + getExerciseHistory', async () => {
    setDb(makeSeed());
    analytics.invalidate();
    for (const variant of analytics.getVariants(getDb())) {
        const card = analytics.getExerciseCardSummary(variant.exercise_key);
        const history = analytics.getExerciseHistory(variant.exercise_key);
        assert.equal(card.best1RM, analytics.getBest1RM(variant.exercise_key), `best1RM distinto en ${variant.exercise_key}`);
        assert.equal(card.count, history.length, `count distinto en ${variant.exercise_key}`);
        if (history.length === 0) {
            assert.equal(card.last, null);
        } else {
            assert.equal(card.last.date, history[0].date, `última serie distinta en ${variant.exercise_key}`);
            assert.equal(card.last.load, history[0].load, `carga final distinta en ${variant.exercise_key}`);
        }
    }
});

await test('E.4 con BD vacía devuelve ceros sin lanzar', async () => {
    setDb({ schema_version: 3, modified_at: '2026-01-01T00:00:00.000Z', seasons: {}, weeks: {} });
    analytics.invalidate();
    const card = analytics.getExerciseCardSummary('no_existe');
    assert.equal(card.best1RM, null);
    assert.equal(card.last, null);
    assert.equal(card.count, 0);
});

await test('E.3 el repinto repetido con los mismos datos produce el mismo HTML', async () => {
    setDb(makeSeed());
    analytics.invalidate();
    setState({ ...getState(), view: 'analytics', analyticsPeriod: 'all_time', analyticsExerciseKey: null, analyticsObsPage: 0 });
    await ui.renderAnalytics();
    const first = app.innerHTML;
    assert.match(first, /Análisis de Esfuerzo/);
    assert.match(first, /Tonelaje/);
    await ui.renderAnalytics();
    assert.equal(app.innerHTML, first, 'la caché cambió el HTML sin que cambiaran los datos');
});

await test('E.3 cambiar de variante invalida la caché', async () => {
    const variants = analytics.getVariants(getDb());
    assert.ok(variants.length >= 2, 'hacen falta 2 variantes en la semilla');
    const before = app.innerHTML;
    setState({ ...getState(), analyticsExerciseKey: variants[1].exercise_key });
    await ui.renderAnalytics();
    assert.notEqual(app.innerHTML, before, 'la caché no se invalidó al cambiar de variante');
    setState({ ...getState(), analyticsExerciseKey: null });
    await ui.renderAnalytics();
    assert.equal(app.innerHTML, before, 'no se recuperó el HTML original al volver a la variante por defecto');
});

await test('E.3 cambiar los datos invalida la caché', async () => {
    const before = app.innerHTML;
    const db = getDb();
    db.weeks.w1.sessions.push(makeSession('s3', '2026-08-15', [
        makeExercise('press_pecho', 'Press de pecho', [
            makeSet(8, 100, 2, '2026-08-15T10:30:00.000Z'),
            makeSet(8, 100, 2, '2026-08-15T10:35:00.000Z')
        ], '2026-08-15T10:30:00.000Z')
    ]));
    db.modified_at = '2026-09-06T00:00:00.000Z';
    setDb(db);
    analytics.invalidate();
    await ui.renderAnalytics();
    assert.notEqual(app.innerHTML, before, 'la caché no se invalidó al cambiar modified_at');
});

await test('E.5 normalizeEquipmentCsv normaliza sin perder comportamiento', async () => {
    // El catálogo tiene dos entradas con el mismo lowercase ("Cable Tower" y
    // "CABLE TOWER"): manda la primera, igual que hacía el bucle original.
    assert.equal(normalizeEquipmentCsv('Cable Tower'), 'Cable Tower');
    assert.equal(normalizeEquipmentCsv('  CABLE TOWER '), 'Cable Tower');
    assert.equal(normalizeEquipmentCsv('cable_tower'), 'cable_tower');
    assert.equal(normalizeEquipmentCsv('Mi máquina'), 'Mi máquina');
    assert.equal(normalizeEquipmentCsv(''), '');
    assert.equal(normalizeEquipmentCsv(null), '');
});

console.log(`Rendimiento preventivo: ${passed}/6`);

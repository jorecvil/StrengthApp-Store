// Fase 4: el índice de analítica se construye una sola vez y se reutiliza
// mientras `db` y `db.modified_at` no cambien (Fase 1.1 → O(n) con caché).
import assert from 'node:assert/strict';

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
    getElementById: () => ({ innerHTML: '', classList: { add: () => {}, remove: () => {} } }),
    querySelector: () => null,
    addEventListener: () => {},
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { analytics } = await import(moduleUrl('analytics.js'));

const set = (reps, load, rir) => ({ set_index: 0, reps, load, rir, rir_is_open_ended: false });
const session = (id, date, sets) => ({
    session_id: id,
    scheduled_date: date,
    session_completion: { status: 'completed', completed_at: `${date}T10:00:00Z` },
    exercises: [{
        exercise_id: 'press',
        name: 'Press de banca',
        machine_name: 'Barra',
        execution: { sets }
    }]
});

const makeDb = (sessions, modifiedAt) => ({
    schema_version: 3,
    seasons: {},
    modified_at: modifiedAt,
    weeks: { w1: { week: { week_number: 1 }, sessions } }
});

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

console.log('--- Fase 4: caché del índice de analítica ---');

const db = makeDb([session('s1', '2026-08-01', [set(8, 80, 2), set(6, 85, 1)])], '2026-08-01T10:00:00Z');

test('construye el índice la primera vez', () => {
    const first = analytics.getObservations(db);
    assert.equal(first.length, 2);
    assert.equal(analytics.getVariants(db).length, 1);
});

test('la segunda consulta reutiliza la misma caché (sin recorrer el DB)', () => {
    const first = analytics.getObservations(db);
    const again = analytics.getObservations(db);
    assert.equal(Object.is(first, again), true, 'la referencia debe ser idéntica');
    assert.equal(Object.is(analytics.getObservations(db), first), true);
});

test('cambia de referencia cuando cambia db.modified_at', () => {
    const before = analytics.getObservations(db);
    const mutated = makeDb(
        [session('s1', '2026-08-01', [set(8, 80, 2), set(6, 85, 1)]), session('s2', '2026-08-03', [set(5, 90, 2)])],
        '2026-08-04T09:00:00Z'
    );
    const after = analytics.getObservations(mutated);
    assert.equal(Object.is(before, after), false, 'el índice debe reconstruirse');
    assert.equal(after.length, 3, 'las nuevas series deben aparecer');
    assert.equal(analytics.getObservations(db).length, 2, 'el DB antiguo sigue teniendo 2');
});

test('misma referencia y mismo modified_at → caché servida (contrato)', () => {
    const same = makeDb([session('s1', '2026-08-01', [set(8, 80, 2)])], '2026-08-01T10:00:00Z');
    const a = analytics.getObservations(same);
    const b = analytics.getObservations(same);
    assert.equal(Object.is(a, b), true);
    assert.equal(a.length, 1);
});

test('invalidate() limpia la caché para forzar la reconstrucción', () => {
    const current = analytics.getObservations(db);
    analytics.invalidate();
    const rebuilt = analytics.getObservations(db);
    assert.equal(Object.is(current, rebuilt), false, 'invalidate debe descartar el índice');
    assert.equal(rebuilt.length, 2);
});

test('invalidate() reinicia también los mapas por variante', () => {
    analytics.getObservations(db);
    analytics.invalidate();
    assert.deepEqual(analytics.getVariants(db), [{ exercise_key: 'press-barra', display_name: 'Press de banca', equipment_name: 'Barra' }]);
});

console.log(`Caché de analítica: ${passed}/6 superados`);

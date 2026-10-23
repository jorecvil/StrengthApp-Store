import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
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
const { logic } = await import(moduleUrl('logic.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));

const makeDb = (sessionStatus = 'in_progress') => ({
    schema_version: 3,
    seasons: {},
    modified_at: '2026-10-22T10:00:00Z',
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1 },
            sessions: [{
                session_id: 's1',
                title: 'Sesión',
                session_completion: { status: sessionStatus, started_at: null, completed_at: null },
                exercises: [{
                    exercise_id: 'e1',
                    name: 'Press banca',
                    machine_name: 'General',
                    baseline: { set_plan: [{ reps: 8, load: 80 }, { reps: 8, load: 80 }, { reps: 8, load: 80 }] },
                    execution: { sets: [
                        { set_index: 0, reps: 8, load: 80, rir: 2, notes: '', is_extra: false },
                        { set_index: 1, reps: 8, load: 80, rir: 2, notes: 'media', is_extra: false },
                        { set_index: 2, reps: 8, load: 80, rir: 2, notes: '', is_extra: false }
                    ] },
                    completion: { status: 'pending', completed_at: null },
                    notes: '',
                    modified_at: '2026-10-22T10:00:00Z'
                }]
            }]
        }
    }
});

const originalRender = ui.render;
const originalToast = ui.toast;
ui.render = async () => {};
ui.toast = () => {};

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

try {
    console.log('--- Borrado y restauración de series ---');

    await test('deleteSet elimina la serie y reindexa el resto', async () => {
        setDb(makeDb());
        const removed = await logic.deleteSet('w1', 's1', 'e1', 1);
        assert.equal(removed.notes, 'media');
        const sets = getDb().weeks.w1.sessions[0].exercises[0].execution.sets;
        assert.equal(sets.length, 2);
        assert.deepEqual(sets.map((set) => set.set_index), [0, 1]);
        assert.deepEqual(sets.map((set) => set.notes), ['', '']);
    });

    await test('insertSet restaura la serie en su posición y reindexa', async () => {
        setDb(makeDb());
        const removed = await logic.deleteSet('w1', 's1', 'e1', 1);
        const ok = await logic.insertSet('w1', 's1', 'e1', 1, removed);
        assert.equal(ok, true);
        const sets = getDb().weeks.w1.sessions[0].exercises[0].execution.sets;
        assert.equal(sets.length, 3);
        assert.deepEqual(sets.map((set) => set.set_index), [0, 1, 2]);
        assert.equal(sets[1].notes, 'media');
    });

    await test('deleteSet no toca una sesión completada', async () => {
        setDb(makeDb('completed'));
        const removed = await logic.deleteSet('w1', 's1', 'e1', 0);
        assert.equal(removed, null);
        assert.equal(getDb().weeks.w1.sessions[0].exercises[0].execution.sets.length, 3);
    });

    await test('actions.deleteSet + undo restaura la serie y avisa', async () => {
        setDb(makeDb());
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', view: 'exercise' });
        let undo = null;
        let actionLabel = null;
        ui.toastAction = (message, label, callback) => { actionLabel = label; undo = callback; };
        try {
            await actions.deleteSet('w1', 's1', 'e1', 1);
            assert.equal(getDb().weeks.w1.sessions[0].exercises[0].execution.sets.length, 2);
            assert.equal(actionLabel, 'Deshacer');
            assert.equal(typeof undo, 'function');
            await undo();
            const sets = getDb().weeks.w1.sessions[0].exercises[0].execution.sets;
            assert.equal(sets.length, 3);
            assert.equal(sets[1].notes, 'media');
        } finally {
            delete ui.toastAction;
        }
    });
} finally {
    ui.render = originalRender;
    ui.toast = originalToast;
}

console.log('Borrado y restauración de series: OK');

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
const { ui } = await import(moduleUrl('ui.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

const makeDb = (sessionStatus) => ({
    schema_version: 3,
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1 },
            sessions: [{
                session_id: 's1',
                title: 'Sesión bloqueada',
                session_completion: { status: sessionStatus, started_at: null, completed_at: sessionStatus === 'completed' ? '2026-10-20T10:00:00Z' : null },
                exercises: [{
                    exercise_id: 'e1',
                    name: 'Press banca',
                    machine_name: 'General',
                    baseline: { planned_sets: 3, planned_reps: 8, planned_load: 80 },
                    execution: { sets: [] },
                    completion: { status: 'pending', completed_at: null },
                    notes: '',
                    modified_at: '2026-10-20T10:00:00Z'
                }]
            }]
        }
    },
    seasons: {},
    modified_at: '2026-10-20T10:00:00Z'
});

const originalRender = ui.render;
const originalToast = ui.toast;
ui.render = async () => {};
ui.toast = () => {};

try {
    console.log('--- Bloqueo de sesión completada ---');

    await test('toggleComplete no modifica un ejercicio de una sesión completada', async () => {
        setDb(makeDb('completed'));
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', view: 'exercise' });
        await logic.toggleComplete('w1', 's1', 'e1');
        const exercise = getDb().weeks.w1.sessions[0].exercises[0];
        assert.equal(exercise.completion.status, 'pending', 'no debe completarse desde una sesión cerrada');
        assert.equal(exercise.completion.completed_at, null);
    });

    await test('toggleComplete sigue funcionando en una sesión en curso', async () => {
        setDb(makeDb('in_progress'));
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', view: 'exercise' });
        await logic.toggleComplete('w1', 's1', 'e1');
        const exercise = getDb().weeks.w1.sessions[0].exercises[0];
        assert.equal(exercise.completion.status, 'completed');
        assert.ok(exercise.completion.completed_at);
    });
} finally {
    ui.render = originalRender;
    ui.toast = originalToast;
}

console.log('Bloqueo de sesión: OK');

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

const makeDb = () => ({
    schema_version: 3,
    seasons: {},
    modified_at: '2026-10-22T10:00:00Z',
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1 },
            sessions: [{
                session_id: 's1',
                title: 'Sesión',
                session_completion: { status: 'completed', started_at: '2026-10-22T09:00:00Z', completed_at: '2026-10-22T10:00:00Z' },
                exercises: [],
                session_notes: '',
                modified_at: '2026-10-22T10:00:00Z'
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
    console.log('--- Reapertura de sesión ---');

    await test('reopenSession vuelve a in_progress y limpia completed_at', async () => {
        setDb(makeDb());
        const session = await logic.reopenSession('w1', 's1');
        assert.equal(session.session_completion.status, 'in_progress');
        assert.equal(session.session_completion.completed_at, null);
        assert.ok(session.session_completion.started_at, 'conserva el inicio original');
        assert.equal(getDb().weeks.w1.sessions[0].session_completion.status, 'in_progress');
    });

    await test('actions.reopenSession no cambia nada si se cancela', async () => {
        setDb(makeDb());
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', view: 'session' });
        const originalConfirm = ui.confirm;
        ui.confirm = async () => false;
        try {
            await actions.reopenSession();
        } finally {
            ui.confirm = originalConfirm;
        }
        assert.equal(getDb().weeks.w1.sessions[0].session_completion.status, 'completed');
    });

    await test('actions.reopenSession reabre si se confirma', async () => {
        setDb(makeDb());
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', view: 'session' });
        const originalConfirm = ui.confirm;
        ui.confirm = async () => true;
        try {
            await actions.reopenSession();
        } finally {
            ui.confirm = originalConfirm;
        }
        assert.equal(getDb().weeks.w1.sessions[0].session_completion.status, 'in_progress');
        assert.equal(getDb().weeks.w1.sessions[0].session_completion.completed_at, null);
    });
} finally {
    ui.render = originalRender;
    ui.toast = originalToast;
}

console.log('Reapertura de sesión: OK');

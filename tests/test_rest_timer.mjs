import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};

const elements = new Map();
const element = (id) => {
    if (!elements.has(id)) {
        elements.set(id, {
            id,
            hidden: true,
            textContent: '',
            innerHTML: '',
            innerText: '',
            value: '',
            classList: { _set: new Set(), add(c) { this._set.add(c); }, remove(c) { this._set.delete(c); }, contains(c) { return this._set.has(c); } }
        });
    }
    return elements.get(id);
};

globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => element(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }), addEventListener: () => {} };
Object.defineProperty(globalThis, 'navigator', {
    value: { vibrate: () => true, clipboard: { readText: async () => '' } },
    configurable: true
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { restTimer } = await import(moduleUrl('restTimer.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { logic } = await import(moduleUrl('logic.js'));
const { getState, setState, setDb } = await import(moduleUrl('data.js'));
const { ui } = await import(moduleUrl('ui.js'));

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

console.log('--- Temporizador de descanso: ciclo de vida ---');

await test('start/pause/resume/stop mantienen un único intervalo', () => {
    restTimer.start(60);
    assert.equal(restTimer.isActive(), true);
    assert.equal(restTimer.get().remaining, 60);
    restTimer.pause();
    assert.equal(restTimer.get().paused, true);
    restTimer.resume();
    assert.equal(restTimer.get().paused, false);
    restTimer.stop();
    assert.equal(restTimer.isActive(), false);
    assert.equal(restTimer.get().remaining, 0);
    assert.equal(restTimer.format(90), '01:30');
    assert.equal(restTimer.format(-5), '00:00');
});

await test('goHome NO detiene el temporizador (U-8: descanso duradero)', async () => {
    // [AUD26-1/U-8] El contrato antiguo (goHome mataba el descanso) era el
    // bug U-8: el timer corría invisible en Home/Planes/Calendario sin forma
    // de cancelarlo. Ahora persiste, la barra global es visible en todas las
    // pantallas y se cancela desde ella.
    const originalRender = ui.render;
    ui.render = async () => {};
    try {
        restTimer.start(90);
        assert.equal(restTimer.isActive(), true);
        await actions.goHome();
        assert.equal(restTimer.isActive(), true, 'navegar a Home no cancela el descanso en curso');
    } finally {
        ui.render = originalRender;
        restTimer.stop();
    }
});

await test('finishSession detiene el temporizador antes de salir', async () => {
    setDb({
        schema_version: 3,
        weeks: {
            w1: {
                week: { week_id: 'w1', week_number: 1 },
                sessions: [{
                    session_id: 's1',
                    title: 'Sesión',
                    exercises: [],
                    session_completion: { status: 'in_progress', started_at: null, completed_at: null }
                }]
            }
        },
        seasons: {},
        modified_at: new Date().toISOString()
    });
    setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1', view: 'session' });

    const originalConfirm = ui.confirm;
    const originalFinish = logic.finishSession;
    const originalViewReport = actions.viewReport;
    let finished = 0;
    ui.confirm = async () => true;
    logic.finishSession = async () => { finished += 1; };
    actions.viewReport = async () => {};
    try {
        restTimer.start(90);
        await actions.finishSession();
        assert.equal(finished, 1);
        assert.equal(restTimer.isActive(), false, 'al finalizar no debe quedar un timer vivo');
    } finally {
        ui.confirm = originalConfirm;
        logic.finishSession = originalFinish;
        actions.viewReport = originalViewReport;
        restTimer.stop();
    }
});

await test('bindTimerBar es idempotente entre renders', () => {
    ui.bindTimerBar();
    ui.bindTimerBar();
    assert.equal(ui._timerBound, true);
});

console.log('Temporizador: ciclo de vida OK');

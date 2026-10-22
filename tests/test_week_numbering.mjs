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
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { actions } = await import(moduleUrl('actions.js'));

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

console.log('--- Numeración de semanas ---');

await test('nextWeekNumber usa max(week_number)+1, no el número de claves', () => {
    assert.equal(typeof logic.nextWeekNumber, 'function');
    assert.equal(logic.nextWeekNumber({ weeks: {} }), 1);
    assert.equal(logic.nextWeekNumber({ weeks: {
        a: { week: { week_number: 1 } },
        b: { week: { week_number: 3 } },
        c: { week: { week_number: 2 } }
    } }), 4);
    // Huecos por borrado: quedan 1 y 3, la siguiente debe ser 4 (no 3).
    assert.equal(logic.nextWeekNumber({ weeks: {
        a: { week: { week_number: 1 } },
        c: { week: { week_number: 3 } }
    } }), 4);
    // Valores corruptos se ignoran.
    assert.equal(logic.nextWeekNumber({ weeks: {
        a: { week: { week_number: 5 } },
        b: { week: { week_number: 'x' } },
        c: { week: {} }
    } }), 6);
    assert.equal(logic.nextWeekNumber(null), 1);
});

await test('createManualWeek respeta el máximo tras borrar una semana', async () => {
    const db = {
        schema_version: 3,
        weeks: {
            w1: { week: { week_id: 'w1', week_number: 1 }, sessions: [] },
            w3: { week: { week_id: 'w3', week_number: 3 }, sessions: [] }
        },
        seasons: {},
        modified_at: new Date().toISOString()
    };
    setDb(db);
    setState({ ...getState(), activeWeekId: null });

    const originalToast = ui.toast;
    const originalOpenWeek = actions.openWeek;
    ui.toast = () => {};
    actions.openWeek = async () => {};
    try {
        await logic.createManualWeek();
    } finally {
        ui.toast = originalToast;
        actions.openWeek = originalOpenWeek;
    }

    const weeks = Object.values(getDb().weeks);
    const created = weeks.find((week) => week.week.week_number === 4);
    assert.ok(created, 'debe crear la semana 4, no la 3');
    assert.equal(weeks.filter((week) => week.week.week_number === 3).length, 1, 'no debe duplicar la 3');
});

console.log('Numeración de semanas: OK');

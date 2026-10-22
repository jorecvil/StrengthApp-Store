import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};
const nodes = Object.create(null);
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => nodes[id] || { focus: () => {}, value: '', classList: { add: () => {}, remove: () => {} } },
    querySelector: () => null,
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { getState } = await import(moduleUrl('data.js'));

ui.render = async () => {};
const sleep = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

console.log('--- Confirmaciones pendientes ---');

await test('abrir un formulario resuelve el confirm pendiente como cancelado', async () => {
    const pending = ui.confirm({ title: '¿Borrar?', message: 'Se perderá' });
    await sleep();
    await ui.openForm({
        formId: 'demo',
        title: 'Demo',
        fields: [{ name: 'name', label: 'Nombre', type: 'text' }]
    });
    const result = await Promise.race([pending, sleep(250).then(() => 'timeout')]);
    assert.equal(result, false, 'la promesa anterior no puede quedar colgada');
    assert.equal(getState().modal, 'form');
});

await test('un segundo confirm resuelve el primero como cancelado', async () => {
    const first = ui.confirm({ title: 'Primero' });
    await sleep();
    const second = ui.confirm({ title: 'Segundo' });
    await sleep();
    const firstResult = await Promise.race([first, sleep(250).then(() => 'timeout')]);
    assert.equal(firstResult, false);
    assert.equal(getState().modal, 'confirm');
    await ui.resolveConfirm(false);
    assert.equal(await second, false);
});

console.log('Confirmaciones pendientes: OK');

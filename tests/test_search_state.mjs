import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};

const fakeInput = {
    value: '',
    focused: 0,
    selection: [0, 0],
    focus() { this.focused += 1; },
    setSelectionRange(start, end) { this.selection = [start, end]; }
};

globalThis.document = {
    body: { className: 'dark' },
    getElementById: () => null,
    querySelector: () => fakeInput,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { getState, setState } = await import(moduleUrl('data.js'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

const originalRender = ui.render;
let renders = 0;
ui.render = async () => { renders += 1; };

try {
    console.log('--- Estado del buscador ---');

    await test('filtrar planos resetea la página y conserva el cursor', async () => {
        setState({ ...getState(), planesQuery: '', planesPage: 2, historyQuery: '', historyPage: 0 });
        fakeInput.value = 'sentadilla';
        fakeInput.selection = [0, 0];
        fakeInput.focused = 0;
        renders = 0;
        ui.setListQuery('planesQuery', 'sentadilla', 'filterPlanes', 4);
        await sleep(180);
        const state = getState();
        assert.equal(state.planesQuery, 'sentadilla');
        assert.equal(state.planesPage, 0, 'la página debe volver a la primera');
        assert.equal(fakeInput.focused, 1, 'el foco debe volver al buscador');
        assert.deepEqual(fakeInput.selection, [4, 4], 'el cursor no debe saltar al final');
        assert.equal(renders, 1);
    });

    await test('filtrar histórico resetea su propia página sin tocar la de planos', async () => {
        setState({ ...getState(), planesQuery: 'sentadilla', planesPage: 0, historyQuery: '', historyPage: 5 });
        fakeInput.value = 'press';
        fakeInput.selection = [0, 0];
        fakeInput.focused = 0;
        ui.setListQuery('historyQuery', 'press', 'filterHistory', 2);
        await sleep(180);
        const state = getState();
        assert.equal(state.historyQuery, 'press');
        assert.equal(state.historyPage, 0);
        assert.equal(state.planesPage, 0);
        assert.deepEqual(fakeInput.selection, [2, 2]);
    });

    await test('sin caret explícito el cursor queda al final del texto', async () => {
        setState({ ...getState(), planesQuery: '', planesPage: 0 });
        fakeInput.value = 'peso muerto';
        fakeInput.selection = [0, 0];
        ui.setListQuery('planesQuery', 'peso muerto', 'filterPlanes');
        await sleep(180);
        assert.deepEqual(fakeInput.selection, ['peso muerto'.length, 'peso muerto'.length]);
    });
} finally {
    ui.render = originalRender;
}

console.log('Estado del buscador: OK');

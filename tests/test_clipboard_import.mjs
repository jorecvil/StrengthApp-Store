// F1: pegado unificado para semana y backup.
import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};

const makeNode = () => ({
    value: '',
    focused: false,
    selected: false,
    focus() { this.focused = true; },
    select() { this.selected = true; }
});
const nodes = {
    jsonInput: makeNode(),
    backupJsonInput: makeNode()
};
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => nodes[id] || null,
    querySelector: () => null,
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

let clipboardText = '';
let clipboardError = null;
Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
        clipboard: {
            readText: async () => {
                if (clipboardError) throw clipboardError;
                return clipboardText;
            }
        }
    }
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { actions } = await import(moduleUrl('actions.js'));
const { ui } = await import(moduleUrl('ui.js'));

const toasts = [];
const originalToast = ui.toast;
ui.toast = (message) => toasts.push(String(message));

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

const reset = () => {
    toasts.length = 0;
    clipboardText = '';
    clipboardError = null;
    nodes.jsonInput.value = '';
    nodes.backupJsonInput.value = '';
    nodes.jsonInput.focused = false;
    nodes.backupJsonInput.focused = false;
};

console.log('--- F1: pegado desde portapapeles ---');

await test('semana: pega y pide Importar', async () => {
    reset();
    clipboardText = '{"week_ref":{}}';
    const result = await actions.pasteFromClipboard();
    assert.equal(result.ok, true);
    assert.equal(nodes.jsonInput.value, clipboardText);
    assert.ok(toasts.some((message) => /pulsa Importar/.test(message)));
});

await test('backup: pega y pide Fusionar o Sobrescribir', async () => {
    reset();
    clipboardText = '{"backup_meta":{}}';
    const result = await actions.pasteBackupFromClipboard();
    assert.equal(result.ok, true);
    assert.equal(nodes.backupJsonInput.value, clipboardText);
    assert.ok(toasts.some((message) => /Fusionar o Sobrescribir/.test(message)));
});

await test('portapapeles vacío: no pisa el textarea y guía al usuario', async () => {
    reset();
    nodes.jsonInput.value = 'contenido previo';
    clipboardText = '   ';
    const result = await actions.pasteFromClipboard();
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'empty');
    assert.equal(nodes.jsonInput.value, 'contenido previo');
    assert.equal(nodes.jsonInput.focused, true);
    assert.ok(toasts.some((message) => /vacío/i.test(message)));
});

await test('error de portapapeles: no lanza y guía al usuario', async () => {
    reset();
    clipboardError = new Error('no disponible');
    const result = await actions.pasteBackupFromClipboard();
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'clipboard-error');
    assert.equal(nodes.backupJsonInput.focused, true);
    assert.ok(toasts.some((message) => /Mantén pulsado/i.test(message)));
});

await test('modal cerrado: no lanza y avisa', async () => {
    reset();
    const original = nodes.jsonInput;
    nodes.jsonInput = null;
    try {
        const result = await actions.pasteFromClipboard();
        assert.equal(result.ok, false);
        assert.equal(result.reason, 'no-target');
        assert.ok(toasts.some((message) => /ventana.*cerró/i.test(message)));
    } finally {
        nodes.jsonInput = original;
    }
});

ui.toast = originalToast;
console.log(`Pegado desde portapapeles: ${passed}/5 superados`);

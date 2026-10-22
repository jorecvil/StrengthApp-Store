import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};

const nodes = {
    jsonInput: { value: '' },
    backupJsonInput: { value: '' }
};
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => nodes[id] || null,
    querySelector: () => null,
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }) };

class FakeFileReader {
    readAsText(file) {
        Promise.resolve().then(() => {
            if (file.fail) this.onerror?.({ target: this });
            else this.onload?.({ target: { result: file.content } });
        });
    }
}
globalThis.FileReader = FakeFileReader;

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { actions } = await import(moduleUrl('actions.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { MAX_IMPORT_BYTES } = await import(moduleUrl('config.js'));

const toasts = [];
const originalToast = ui.toast;
ui.toast = (message) => toasts.push(String(message));

const inputWith = (file) => ({ files: [file], value: 'C:\\fakepath\\archivo.json' });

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
    console.log('--- Reelección del mismo archivo ---');

    await test('handleFileSelect limpia el input y carga el contenido', async () => {
        nodes.jsonInput.value = '';
        const input = inputWith({ size: 10, content: '{"week_ref":{}}' });
        await actions.handleFileSelect(input);
        assert.equal(input.value, '', 'debe limpiarse para poder elegir el mismo archivo');
        assert.equal(nodes.jsonInput.value, '{"week_ref":{}}');
    });

    await test('handleFileSelect limpia el input si la lectura falla', async () => {
        nodes.jsonInput.value = '';
        const input = inputWith({ size: 10, fail: true });
        await assert.rejects(() => actions.handleFileSelect(input));
        assert.equal(input.value, '');
        assert.ok(toasts.some((message) => /Error al leer/.test(message)));
    });

    await test('handleFileSelect limpia el input si el archivo es demasiado grande', async () => {
        const input = inputWith({ size: MAX_IMPORT_BYTES + 1, content: '' });
        await actions.handleFileSelect(input);
        assert.equal(input.value, '');
        assert.ok(toasts.some((message) => /tamaño máximo/.test(message)));
    });

    await test('handleBackupFileSelect limpia el input y carga el contenido', async () => {
        nodes.backupJsonInput.value = '';
        const input = inputWith({ size: 10, content: '{"backup_meta":{}}' });
        await actions.handleBackupFileSelect(input);
        assert.equal(input.value, '');
        assert.equal(nodes.backupJsonInput.value, '{"backup_meta":{}}');
    });

    await test('handleBackupFileSelect limpia el input si la lectura falla', async () => {
        nodes.backupJsonInput.value = '';
        const input = inputWith({ size: 10, fail: true });
        await assert.rejects(() => actions.handleBackupFileSelect(input));
        assert.equal(input.value, '');
    });
} finally {
    ui.toast = originalToast;
}

console.log('Reelección de archivo: OK');

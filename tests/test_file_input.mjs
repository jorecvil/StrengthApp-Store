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

    await test('handleFileSelect limpia el input y no lanza si la lectura falla', async () => {
        nodes.jsonInput.value = '';
        const input = inputWith({ size: 10, fail: true });
        const result = await actions.handleFileSelect(input);
        assert.equal(result.ok, false);
        assert.equal(result.reason, 'read-error');
        assert.equal(input.value, '');
        assert.ok(toasts.some((message) => /Error al leer/.test(message)));
    });

    await test('handleFileSelect limpia el input si el archivo es demasiado grande', async () => {
        const input = inputWith({ size: MAX_IMPORT_BYTES + 1, content: '' });
        const result = await actions.handleFileSelect(input);
        assert.equal(result.ok, false);
        assert.equal(result.reason, 'too-large');
        assert.equal(input.value, '');
        assert.ok(toasts.some((message) => /tamaño máximo/.test(message)));
    });

    await test('handleFileSelect no lanza si el modal se cerró', async () => {
        const original = nodes.jsonInput;
        nodes.jsonInput = null;
        try {
            const input = inputWith({ size: 10, content: '{"week_ref":{}}' });
            const result = await actions.handleFileSelect(input);
            assert.equal(result.ok, false);
            assert.equal(result.reason, 'no-target');
            assert.ok(toasts.some((message) => /ventana.*cerró/i.test(message)));
        } finally {
            nodes.jsonInput = original;
        }
    });

    await test('handleBackupFileSelect limpia el input y carga el contenido', async () => {
        nodes.backupJsonInput.value = '';
        const input = inputWith({ size: 10, content: '{"backup_meta":{}}' });
        await actions.handleBackupFileSelect(input);
        assert.equal(input.value, '');
        assert.equal(nodes.backupJsonInput.value, '{"backup_meta":{}}');
    });

    await test('handleBackupFileSelect no lanza si la lectura falla', async () => {
        nodes.backupJsonInput.value = '';
        const input = inputWith({ size: 10, fail: true });
        const result = await actions.handleBackupFileSelect(input);
        assert.equal(result.ok, false);
        assert.equal(result.reason, 'read-error');
        assert.equal(input.value, '');
    });

    await test('una lectura antigua no pisa el archivo más reciente', async () => {
        const originalReader = globalThis.FileReader;
        const pending = [];
        globalThis.FileReader = class {
            readAsText(file) {
                pending.push({ reader: this, file });
            }
        };
        try {
            nodes.jsonInput.value = '';
            const input = { files: [{ size: 10, content: '{"old":true}' }], value: 'old.json' };
            const first = actions.handleFileSelect(input);
            await Promise.resolve();
            input.files = [{ size: 10, content: '{"new":true}' }];
            input.value = 'new.json';
            const second = actions.handleFileSelect(input);
            await Promise.resolve();

            const newRead = pending.find((item) => item.file.content.includes('new'));
            newRead.reader.onload?.({ target: { result: newRead.file.content } });
            const secondResult = await second;
            assert.equal(secondResult.ok, true);
            assert.equal(nodes.jsonInput.value, '{"new":true}');

            const oldRead = pending.find((item) => item.file.content.includes('old'));
            oldRead.reader.onload?.({ target: { result: oldRead.file.content } });
            const firstResult = await first;
            assert.equal(firstResult.ok, false);
            assert.equal(firstResult.reason, 'superseded');
            assert.equal(nodes.jsonInput.value, '{"new":true}');
        } finally {
            globalThis.FileReader = originalReader;
        }
    });
} finally {
    ui.toast = originalToast;
}

console.log('Reelección de archivo: OK');

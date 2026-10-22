// Fase 4: el guardado con debounce (Fase 1.2) debe coalescer escrituras,
// respetar flushSave() y no arrancar el backup hasta que se pide.
import assert from 'node:assert/strict';

const storage = Object.create(null);
let writes = [];
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => { storage[key] = String(value); writes.push(key); } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => { Object.keys(storage).forEach((key) => delete storage[key]); writes = []; } }
});

globalThis.localStorage = storage;
globalThis.document = {
    body: { className: 'dark' },
    getElementById: () => ({ innerHTML: '', classList: { add: () => {}, remove: () => {} } }),
    querySelector: () => null,
    addEventListener: () => {},
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { utils } = await import(moduleUrl('utils.js'));
const { STORE_KEY, DB_SCHEMA_VERSION } = await import(moduleUrl('config.js'));

const DEBOUNCE_MS = 400;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const mainWrites = () => writes.filter((key) => key === STORE_KEY).length;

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

console.log('--- Fase 4: debounce de utils.save ---');

await test('save() no escribe en el acto', async () => {
    storage.clear();
    utils.save({ schema_version: 0, weeks: { a: { n: 1 } } });
    assert.equal(mainWrites(), 0, 'no debe escribir síncronamente');
    await sleep(DEBOUNCE_MS + 80);
    assert.equal(mainWrites(), 1, 'una única escritura tras el debounce');
});

await test('sella schema_version y modified_at antes de persistir', async () => {
    storage.clear();
    const payload = { schema_version: 0, weeks: {} };
    utils.save(payload);
    await sleep(DEBOUNCE_MS + 80);
    const stored = JSON.parse(storage[STORE_KEY]);
    assert.equal(stored.schema_version, DB_SCHEMA_VERSION);
    assert.match(stored.modified_at, /^\d{4}-\d{2}-\d{2}T/);
});

await test('una ráfaga de guardados se coalesce en una sola escritura', async () => {
    storage.clear();
    for (let i = 0; i < 5; i++) utils.save({ schema_version: 0, weeks: { [`w${i}`]: { n: i } } });
    assert.equal(mainWrites(), 0);
    await sleep(DEBOUNCE_MS + 80);
    assert.equal(mainWrites(), 1, 'las 5 llamadas deben producir 1 escritura');
    assert.deepEqual(Object.keys(JSON.parse(storage[STORE_KEY]).weeks), ['w4'], 'gana el último payload');
});

await test('flushSave() escribe ya y cancela el timer pendiente', async () => {
    storage.clear();
    utils.save({ schema_version: 0, weeks: { immediate: {} } });
    assert.equal(mainWrites(), 0);
    assert.equal(utils.flushSave(), true);
    assert.equal(mainWrites(), 1, 'flushSave debe escribir de inmediato');
    await sleep(DEBOUNCE_MS + 80);
    assert.equal(mainWrites(), 1, 'el timer cancelado no debe escribir otra vez');
});

await test('skipQuotaCheck escribe síncronamente sin crear timer', async () => {
    storage.clear();
    utils.save({ schema_version: 0, weeks: { sync: {} } }, null, true);
    assert.equal(mainWrites(), 1, 'escritura inmediata');
    await sleep(DEBOUNCE_MS + 80);
    assert.equal(mainWrites(), 1, 'sin segunda escritura');
});

await test('el backup automático no se dispara dentro del debounce', async () => {
    storage.clear();
    let backupCalls = 0;
    utils.save({ schema_version: 0, weeks: { backup: {} } }, () => { backupCalls += 1; });
    await sleep(DEBOUNCE_MS + 80);
    assert.equal(mainWrites(), 1);
    assert.equal(backupCalls, 0, 'el backup espera a flushBackup');
    utils.flushSave({ final: true });
    assert.equal(backupCalls, 1, 'flushSave({final:true}) dispara el backup una vez');
    utils.flushBackup();
    assert.equal(backupCalls, 1, 'el backup no se repite');
});

console.log(`Debounce de guardado: ${passed}/6 superados`);

// Fase D: errores silenciosos.
//   D.2 submitForm no deja el modal de IA en "Generando…"
//   D.3 ai.init() no registra el listener de disponibilidad dos veces
//   D.5 writeNow avisa (throttled) cuando el guardado definitivo falla
//   D.6 ask() respeta un timeout corto (canonicalize no bloquea 45 s)
//   D.1/D.4 comprobación estática de app.js (handler global + arranque)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const handlers = new Map();
const app = {
    innerHTML: '',
    addEventListener: (type, handler) => handlers.set(type, handler),
    classList: { add: () => {}, remove: () => {} }
};
const nodeOverrides = {};

let storageBroken = false;
const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: {
        value: (key, value) => {
            if (storageBroken) throw new Error('QuotaExceededError');
            storage[key] = String(value);
        }
    },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => Object.keys(storage).forEach((key) => delete storage[key]) }
});
globalThis.localStorage = storage;

globalThis.document = {
    visibilityState: 'visible',
    body: { className: 'dark' },
    getElementById: (id) => (id === 'app' ? app : (nodeOverrides[id] ?? null)),
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };
Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { readText: async () => '' } },
    configurable: true
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { getState, setState } = await import(moduleUrl('data.js'));
const { utils } = await import(moduleUrl('utils.js'));
const { ai } = await import(moduleUrl('ai.js'));

const toasts = [];
ui.toast = (msg) => { toasts.push(String(msg)); };
ui.render = () => {};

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

console.log('--- Fase D: errores silenciosos ---');

await test('D.2 si submitForm falla, el modal de IA no queda en "Generando…"', async () => {
    setState({ ...getState(), aiOutput: { title: '✨ Generando rutina', loading: true, text: '' } });
    await actions.submitForm('add_exercise', { weekId: 'nope', sessionId: 'nope', name: 'Press' });
    const out = getState().aiOutput;
    assert.equal(out.loading, false, 'loading sigue a true');
    assert.equal(typeof out.error, 'string');
    assert.ok(toasts.some((t) => t.startsWith('⚠️')), 'no se avisó del fallo');
    setState({ ...getState(), aiOutput: null });
});

await test('D.3 init() sólo registra un listener de disponibilidad', async () => {
    let listeners = 0;
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        addListener: async () => { listeners += 1; return { remove: async () => {} }; },
        prompt: async () => ({ text: 'x' })
    });
    await ai.init();
    await ai.init();
    await ai.init();
    assert.equal(listeners, 1, `addListener se llamó ${listeners} veces`);
});

await test('D.6 ask() respeta opts.timeoutMs (canonicalize no bloquea 45 s)', async () => {
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: () => new Promise(() => { /* nunca responde */ })
    });
    await ai.init();
    const started = Date.now();
    await assert.rejects(() => ai.ask('hola', 16, { timeoutMs: 120 }), /tardó demasiado/);
    const elapsed = Date.now() - started;
    assert.ok(elapsed < 3000, `tardó ${elapsed} ms`);
    ai._reset();
});

await test('D.5 writeNow avisa cuando el guardado definitivo falla', async () => {
    let notified = 0;
    const original = utils.notifySaveError;
    utils.notifySaveError = () => { notified += 1; };
    storageBroken = true;
    try {
        const ok = utils.writeNow({ schema_version: 1 }, true);
        assert.equal(ok, false, 'writeNow devolvió true con el almacenamiento roto');
        assert.equal(notified, 1, 'no se avisó del fallo de guardado');
    } finally {
        storageBroken = false;
        utils.notifySaveError = original;
    }
});

await test('D.5 el aviso de guardado está throttled (no spamea el toast)', async () => {
    toasts.length = 0;
    utils.notifySaveError();
    utils.notifySaveError();
    utils.notifySaveError();
    // El aviso importa ui.js de forma diferida: hay que esperar al microtask.
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(toasts.length, 1, `se emitieron ${toasts.length} toasts`);
    assert.match(toasts[0], /No se pudo guardar/);
});

await test('D.5 writeNow no avisa cuando el guardado funciona', async () => {
    let notified = 0;
    const original = utils.notifySaveError;
    utils.notifySaveError = () => { notified += 1; };
    try {
        assert.equal(utils.writeNow({ schema_version: 1 }, true), true);
        assert.equal(notified, 0, 'aviso innecesario en un guardado correcto');
    } finally {
        utils.notifySaveError = original;
    }
});

await test('D.1/D.4 app.js instala el handler global y protege el arranque', async () => {
    const source = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8');
    assert.match(source, /unhandledrejection/, 'falta el handler de promesas no manejadas');
    assert.match(source, /init\(\)\.catch\(showBootError\)/, 'el arranque no está protegido');
});

console.log(`Errores silenciosos: ${passed}/7`);

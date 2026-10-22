// Reauditoría H1–H5: correcciones de la auditoría senior (sept. 2026).
//   H1 utils.load preserva los bytes corruptos antes de devolver BD vacía
//   H2 backup.restore aborta si utils.save falla por cuota
//   H3 ui.toast cancela el temporizador anterior al encadenar
//   H4 wakeLock.release() espera al request en vuelo (sin cerrojos huérfanos)
//   H5 backup.download avisa cuando el timestamp no existe
import assert from 'node:assert/strict';

// --- Mocks de entorno (Node) ---
const storage = Object.create(null);
let storageBroken = false;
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

const toastEl = {
    innerText: '',
    classList: { _set: new Set(), add(c) { this._set.add(c); }, remove(c) { this._set.delete(c); }, contains(c) { return this._set.has(c); } }
};
globalThis.document = {
    visibilityState: 'visible',
    body: { className: 'dark', appendChild() {}, removeChild() {} },
    getElementById: (id) => (id === 'toast' ? toastEl : (id === 'app' ? { innerHTML: '' } : null)),
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };
Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { writeText: async () => {}, readText: async () => '' } },
    configurable: true
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { utils } = await import(moduleUrl('utils.js'));
const { backup } = await import(moduleUrl('backup.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { wakeLock } = await import(moduleUrl('config.js'));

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

console.log('--- Reauditoría H1–H5 ---');

await test('H1 utils.load preserva los bytes corruptos en una clave de recuperación', async () => {
    const corrupt = '{"weeks":{"w1":{"week":{"week_number":1';
    storage.strength_app_v6_data = corrupt;
    const db = utils.load();
    assert.equal(db.weeks && Object.keys(db.weeks).length, 0, 'la BD devuelta debe estar vacía');
    const recoveryKeys = Object.keys(storage).filter((k) => k.startsWith('strength_app_v6_data__recover__'));
    assert.equal(recoveryKeys.length, 1, `se esperaban 1 clave de recuperación, hay ${recoveryKeys.length}`);
    assert.equal(storage[recoveryKeys[0]], corrupt, 'los bytes originales deben estar intactos');
    assert.equal(Object.prototype.hasOwnProperty.call(storage, 'strength_app_v6_data'), false, 'STORE_KEY debe haberse borrado para evitar re-pisar los bytes');
});

await test('H1 utils.load no afecta a un JSON válido', async () => {
    Object.keys(storage).forEach((k) => delete storage[k]);
    storage.strength_app_v6_data = JSON.stringify({ schema_version: 3, weeks: { w1: { week: { week_id: 'w1', week_number: 1 }, sessions: [] } }, seasons: {}, created_at: '2026-01-01T00:00:00.000Z', modified_at: '2026-01-01T00:00:00.000Z' });
    const db = utils.load();
    assert.equal(Object.keys(db.weeks).length, 1);
    const recoveryKeys = Object.keys(storage).filter((k) => k.startsWith('strength_app_v6_data__recover__'));
    assert.equal(recoveryKeys.length, 0, 'no debe crearse clave de recuperación con JSON válido');
});

await test('H2 backup.restore aborta y avisa cuando utils.save falla por cuota', async () => {
    // Sembrar un backup válido y un store_KEY "corrupto" para forzar el camino de cuota.
    const validBackup = {
        schema_version: 3,
        weeks: { w1: { week: { week_id: 'w1', week_number: 1 }, sessions: [{ session_id: 's1', title: 'A', goal_summary: '', scheduled_date: null, session_completion: { status: 'pending', started_at: null, completed_at: null }, session_notes: '', modified_at: '2026-01-01T00:00:00.000Z', exercises: [] }] } },
        seasons: {},
        created_at: '2026-01-01T00:00:00.000Z',
        modified_at: '2026-01-01T00:00:00.000Z'
    };
    const ts = '2026-01-01T00-00-00.000Z';
    storage[`strength_app_backup_${ts}`] = JSON.stringify(validBackup);
    // Asegurar que utils.save (writeNow skipQuota) lance por cuota en STORE_KEY.
    storage.strength_app_v6_data = '';
    storageBroken = true;
    const toasts = [];
    const actions = { goHome: async () => { goHomeCalled = true; } };
    let goHomeCalled = false;
    try {
        const ok = await backup.restore(ts, actions, (msg) => toasts.push(String(msg)));
        assert.equal(ok, false, 'debe devolver false');
        assert.equal(goHomeCalled, false, 'no debe invocar actions.goHome si falló el guardado');
        assert.ok(toasts.some((t) => t.includes('almacenamiento lleno')), `toasts: ${JSON.stringify(toasts)}`);
    } finally {
        storageBroken = false;
    }
});

await test('H3 ui.toast cancela el temporizador anterior al encadenar', async () => {
    toastEl.innerText = '';
    toastEl.classList._set.clear();
    ui._toastTimer = null;
    ui.toast('A');
    const idA = ui._toastTimer;
    assert.ok(idA, 'la primera llamada debe programar un temporizador');
    ui.toast('B');
    const idB = ui._toastTimer;
    assert.notEqual(idA, idB, 'la segunda llamada debe reasignar el temporizador (cancelar el anterior)');
    assert.equal(toastEl.innerText, 'B');
    clearTimeout(idB);
    clearTimeout(idA);
});

await test('H4 wakeLock.release() espera al request en vuelo (sin cerrojos huérfanos)', async () => {
    wakeLock.lock = null;
    let sentinelReleased = false;
    const sentinel = { released: false, release: async () => { sentinelReleased = true; sentinel.released = true; } };
    globalThis.navigator.wakeLock = {
        request: async () => {
            // Resolver en el siguiente microtask para forzar el solapamiento
            // entre `request()` y `release()`.
            await Promise.resolve();
            wakeLock.lock = sentinel;
            return sentinel;
        }
    };
    // Llamar sin `await` para iniciar la request mientras está pendiente.
    const reqP = wakeLock.request();
    const relP = wakeLock.release();
    await Promise.all([reqP, relP]);
    assert.equal(wakeLock.lock, null, 'el cerrojo debe quedar liberado, no huérfano');
    assert.equal(sentinelReleased, true, 'la API nativa debe haber recibido release()');
    delete globalThis.navigator.wakeLock;
});

await test('H5 backup.download avisa cuando el timestamp no existe', async () => {
    const toasts = [];
    const ok = await backup.download('no-existe', (msg) => toasts.push(String(msg)));
    assert.equal(ok, false);
    assert.ok(toasts.some((t) => t.includes('Backup no encontrado')), `toasts: ${JSON.stringify(toasts)}`);
});

console.log(`Reauditoría H1–H5: ${passed}/6`);

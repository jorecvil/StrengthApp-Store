// Fase 4: absorbe las aserciones únicas de tests/test_security_merge.js
// (suite huérfana CJS que cargaba el <script> inline que ya no existe).
import assert from 'node:assert/strict';

const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => { storage[key] = String(value); } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => Object.keys(storage).forEach((key) => delete storage[key]) }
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
Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { readText: async () => '' }, wakeLock: undefined },
    configurable: true
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { utils } = await import(moduleUrl('utils.js'));
const { validate } = await import(moduleUrl('validate.js'));
const { analytics } = await import(moduleUrl('analytics.js'));
const { LLM_PROMPT_TEMPLATE, MAX_IMPORT_BYTES } = await import(moduleUrl('config.js'));
const { setDb } = await import(moduleUrl('data.js'));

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

console.log('--- Fase 4: regresiones heredadas de test_security_merge ---');

await test('encodeParam/decodeParam hacen round-trip de caracteres peligrosos', () => {
    const param = 'Bicep\'s "Curl" <script>';
    const encoded = utils.encodeParam(param);
    assert.equal(encoded.includes("'"), false);
    assert.equal(encoded.includes('"'), false);
    assert.equal(encoded.includes('<'), false);
    assert.equal(utils.decodeParam(encoded), param);
});

await test('uuid es único en 100 generaciones', () => {
    const ids = new Set();
    for (let i = 0; i < 100; i++) ids.add(utils.uuid());
    assert.equal(ids.size, 100);
});

await test('formatDate devuelve "-" ante fechas inválidas', () => {
    assert.equal(utils.formatDate('not-a-date'), '-');
    assert.equal(utils.formatDate(null), '-');
    assert.equal(utils.formatDate(undefined), '-');
});

await test('validate.json rechaza payloads por encima de MAX_IMPORT_BYTES', () => {
    assert.throws(() => validate.json('x'.repeat(MAX_IMPORT_BYTES + 1)), /tamaño máximo/);
});

await test('LLM_PROMPT_TEMPLATE contiene un JSON que pasa validate.json()', () => {
    assert.equal(typeof LLM_PROMPT_TEMPLATE, 'string');
    const jsonMatch = LLM_PROMPT_TEMPLATE.match(/\{[\s\S]*\}/);
    assert.notEqual(jsonMatch, null, 'el prompt debe incluir un bloque JSON');
    const clean = validate.json(jsonMatch[0]);
    assert.equal(clean.week.week_number, 1);
    assert.equal(clean.sessions.length, 1);
    assert.equal(clean.sessions[0].session_id, 'A');
    assert.equal(clean.sessions[0].exercises.length, 3);

    const first = clean.sessions[0].exercises[0];
    assert.equal(first.exercise_id, 'press_pecho-hammer_strength');
    assert.equal(first.baseline.set_plan.length, 2);
    assert.equal(first.baseline.set_plan[0].reps, 8);
    assert.equal(first.baseline.set_plan[0].load, 50);

    const second = clean.sessions[0].exercises[1];
    assert.equal(second.baseline.planned_sets, 3);
    assert.equal(second.baseline.planned_reps, 15);
});

await test('backupJSON descarta semanas malformadas sin romper el proceso', async () => {
    const clean = await validate.backupJSON(JSON.stringify({
        backup_meta: { date: '2026-08-15', version: '6.7' },
        data: {
            weeks: {
                w_valid: { week: { week_id: 'w_valid', week_number: 1 }, sessions: [] },
                w_bad: null
            }
        }
    }));
    assert.ok(clean.weeks.w_valid);
    assert.equal(clean.weeks.w_bad, undefined);
});

await test('exportToCSV neutraliza la inyección de fórmulas en celdas libres', () => {
    setDb({ schema_version: 3, seasons: {}, modified_at: '2026-08-20T10:00:00Z', weeks: {} });
    const db = {
        schema_version: 3,
        seasons: {},
        modified_at: '2026-08-20T10:00:00Z',
        weeks: {
            w1: {
                week: { week_number: 1 },
                sessions: [{
                    session_id: 's1',
                    scheduled_date: '2026-08-20',
                    session_completion: { status: 'completed', completed_at: '2026-08-20T10:00:00Z' },
                    exercises: [{
                        exercise_id: 'press',
                        name: 'Press de banca',
                        machine_name: '=HYPERLINK("http://evil")',
                        execution: { sets: [{ set_index: 0, reps: 8, load: 80, rir: 2, notes: '=1+1' }] }
                    }]
                }]
            }
        }
    };
    const key = analytics.getVariants(db)[0].exercise_key;
    const csv = analytics.exportToCSV(key, 'all_time', db);
    assert.match(csv, /^Fecha,Variante/);
    assert.equal(csv.includes('"\'=HYPERLINK(""http://evil"")"'), true, 'máquina: entrecomillada y prefijada con comilla simple');
    assert.equal(csv.includes(',"\'=1+1"'), true, 'notas: entrecomillada y prefijada con comilla simple');
    assert.equal(csv.split('\n').length >= 2, true);
    setDb({ schema_version: 3, seasons: {}, weeks: {}, modified_at: null });
});

await test('getBest1RM devuelve null cuando no hay datos', () => {
    setDb({ schema_version: 3, seasons: {}, weeks: {}, modified_at: '2026-08-20T10:00:00Z' });
    analytics.invalidate();
    assert.equal(analytics.getBest1RM('ejercicio_inexistente'), null);
});

await test('downloadCSV añade BOM UTF-8 y cae al portapapeles si falla el share', async () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    const originalCreateElement = document.createElement;
    const originalAppend = document.body.appendChild;
    const originalRemove = document.body.removeChild;
    const originalCapacitor = globalThis.Capacitor;
    const originalWindowCapacitor = window.Capacitor;
    const originalWriteText = navigator.clipboard.writeText;
    let blob = null;
    const copied = [];
    try {
        URL.createObjectURL = (value) => { blob = value; return 'blob:test'; };
        URL.revokeObjectURL = () => {};
        document.createElement = () => ({ click: () => {} });
        document.body.appendChild = () => {};
        document.body.removeChild = () => {};
        window.Capacitor = null;
        globalThis.Capacitor = null;

        const status = await utils.downloadCSV('a,b\n1,2', 'x.csv');
        assert.equal(status, 'download');
        const bytes = new Uint8Array(await blob.arrayBuffer());
        assert.deepEqual([...bytes.slice(0, 3)], [0xEF, 0xBB, 0xBF], 'el CSV debe empezar por BOM UTF-8');

        navigator.clipboard.writeText = async (value) => copied.push(value);
        globalThis.Capacitor = {
            isNativePlatform: () => true,
            Plugins: { Filesystem: { writeFile: async () => { throw new Error('sin espacio'); } }, Share: {} }
        };
        window.Capacitor = globalThis.Capacitor;
        const fallback = await utils.downloadCSV('a,b', 'x.csv');
        assert.equal(fallback, 'clipboard');
        assert.equal(copied[0].charCodeAt(0), 0xFEFF);
    } finally {
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
        document.createElement = originalCreateElement;
        document.body.appendChild = originalAppend;
        document.body.removeChild = originalRemove;
        globalThis.Capacitor = originalCapacitor;
        window.Capacitor = originalWindowCapacitor;
        if (originalWriteText === undefined) delete navigator.clipboard.writeText;
        else navigator.clipboard.writeText = originalWriteText;
    }
});

console.log(`Regresiones heredadas: ${passed}/9 superados`);

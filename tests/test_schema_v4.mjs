// F2: schema v4 aditivo, copia pre-v4, catálogos y remapeo de temporadas.
import assert from 'node:assert/strict';

const storage = Object.create(null);
let failKey = null;
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => {
        if (failKey && key === failKey) throw new Error('QuotaExceededError');
        storage[key] = String(value);
    },
    removeItem: (key) => { delete storage[key]; },
    clear: () => Object.keys(storage).forEach((key) => delete storage[key])
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };
globalThis.document = {
    body: { className: 'dark' },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText: async () => {} } }
});

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { STORE_KEY, DB_SCHEMA_VERSION } = await import(moduleUrl('config.js'));
const { utils } = await import(moduleUrl('utils.js'));
const { validate } = await import(moduleUrl('validate.js'));
const { mergeEngine } = await import(moduleUrl('merge.js'));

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

const resetStorage = () => {
    Object.keys(storage).forEach((key) => delete storage[key]);
    failKey = null;
};

const exercise = (id, equipment, machine = '') => ({
    exercise_id: id,
    name: id,
    equipment_csv_name: equipment,
    machine_name: machine,
    execution: { sets: [] }
});

const v3Data = () => ({
    schema_version: 3,
    created_at: '2026-01-01T00:00:00.000Z',
    modified_at: '2026-01-02T00:00:00.000Z',
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1, modified_at: '2026-01-01T00:00:00.000Z' },
            sessions: [{
                session_id: 's1',
                title: 'Día',
                scheduled_date: null,
                exercises: [
                    exercise('press_pecho', 'General'),
                    exercise('press_pecho', 'Máquina'),
                    exercise('press_pecho', 'Hammer Strength')
                ]
            }]
        }
    },
    seasons: {
        season1: {
            season_id: 'season1',
            name: 'Temporada',
            start_date: '2026-01-01',
            end_date: null,
            priority_exercise_keys: [
                'press_pecho-general',
                'press_pecho-maquina',
                'press_pecho-maquina',
                'press_pecho-hammer_strength',
                'clave-desconocida'
            ],
            created_at: '2026-01-01T00:00:00.000Z',
            modified_at: '2026-01-01T00:00:00.000Z'
        }
    }
});

console.log('--- F2: schema v4, catálogos y migración ---');

await test('DB_SCHEMA_VERSION es 4', () => {
    assert.equal(DB_SCHEMA_VERSION, 4);
});

await test('migra v3 a v4, crea copia pre-v4 y remapea prioridades', () => {
    resetStorage();
    const original = v3Data();
    storage[STORE_KEY] = JSON.stringify(original);
    const migrated = utils.load();
    assert.equal(migrated.schema_version, 4);
    assert.deepEqual(migrated.catalogs, { exercises: {}, machines: {} });
    assert.deepEqual(migrated.seasons.season1.priority_exercise_keys, [
        'press_pecho',
        'press_pecho-machine',
        'press_pecho-hammer_strength',
        'clave-desconocida'
    ]);
    assert.deepEqual(migrated.weeks, original.weeks, 'la migración no puede tocar semanas ni sesiones');
    assert.ok(storage[`${STORE_KEY}__pre_v4`], 'debe existir copia pre-v4');
    assert.equal(JSON.parse(storage[`${STORE_KEY}__pre_v4`]).schema_version, 3);
});

await test('la migración v4 es idempotente', () => {
    resetStorage();
    storage[STORE_KEY] = JSON.stringify(v3Data());
    const first = utils.load();
    const second = utils.load();
    assert.equal(second.schema_version, 4);
    assert.deepEqual(second.seasons.season1.priority_exercise_keys, first.seasons.season1.priority_exercise_keys);
    assert.deepEqual(second.weeks, first.weeks);
    assert.equal(second.modified_at, first.modified_at, 'una segunda carga no debe reescribir la migración');
});

await test('si falla la copia pre-v4, no se persiste v4', () => {
    resetStorage();
    storage[STORE_KEY] = JSON.stringify(v3Data());
    failKey = `${STORE_KEY}__pre_v4`;
    const loaded = utils.load();
    assert.equal(loaded.schema_version, 3);
    assert.equal(loaded.catalogs, undefined);
    assert.equal(JSON.parse(storage[STORE_KEY]).schema_version, 3);
});

await test('si falla la escritura v4, los datos v3 quedan intactos', () => {
    resetStorage();
    storage[STORE_KEY] = JSON.stringify(v3Data());
    failKey = STORE_KEY;
    const loaded = utils.load();
    assert.equal(loaded.schema_version, 3);
    assert.equal(JSON.parse(storage[STORE_KEY]).schema_version, 3);
    assert.ok(storage[`${STORE_KEY}__pre_v4`]);
});

await test('conserva catálogos existentes al migrar', () => {
    resetStorage();
    const data = v3Data();
    data.catalogs = {
        exercises: { custom_press: { id: 'custom_press', name: 'Press custom', custom: true } },
        machines: { custom_polea: { id: 'custom_polea', name: 'Polea custom', equipment_csv: 'Polea custom', custom: true } }
    };
    storage[STORE_KEY] = JSON.stringify(data);
    const migrated = utils.load();
    assert.equal(migrated.schema_version, 4);
    assert.equal(migrated.catalogs.exercises.custom_press.name, 'Press custom');
    assert.equal(migrated.catalogs.machines.custom_polea.name, 'Polea custom');
});

await test('backup v3 sin catálogos se acepta con catálogos vacíos', async () => {
    const clean = await validate.backupJSON(JSON.stringify({
        backup_meta: { date: '2026-10-23' },
        data: { schema_version: 3, weeks: v3Data().weeks, seasons: {} }
    }));
    assert.equal(clean.schema_version, 4);
    assert.deepEqual(clean.catalogs, { exercises: {}, machines: {} });
});

await test('backup v4 conserva catálogos y descarta IDs reservados', async () => {
    const catalogs = JSON.parse('{"exercises":{"custom_press":{"id":"custom_press","name":"Press custom","group":"pecho","custom":true},"__proto__":{"id":"__proto__","name":"Malicioso"}},"machines":{"custom_polea":{"id":"custom_polea","name":"Polea custom","equipment_csv":"Polea custom","custom":true},"constructor":{"id":"constructor","name":"Maliciosa"}}}');
    const clean = await validate.backupJSON(JSON.stringify({
        backup_meta: { date: '2026-10-23' },
        data: {
            schema_version: 4,
            weeks: v3Data().weeks,
            seasons: {},
            catalogs
        }
    }));
    assert.equal(clean.catalogs.exercises.custom_press.name, 'Press custom');
    assert.equal(clean.catalogs.machines.custom_polea.name, 'Polea custom');
    assert.equal(Object.prototype.hasOwnProperty.call(clean.catalogs.exercises, '__proto__'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(clean.catalogs.machines, 'constructor'), false);
});

await test('merge de catálogos: gana el más reciente y respeta IDs base', () => {
    const merged = mergeEngine.mergeCatalogs(
        {
            exercises: {
                custom_press: { id: 'custom_press', name: 'Viejo', modified_at: '2026-01-01T00:00:00.000Z' },
                local_only: { id: 'local_only', name: 'Local', modified_at: '2026-01-01T00:00:00.000Z' }
            },
            machines: {}
        },
        {
            exercises: {
                custom_press: { id: 'custom_press', name: 'Nuevo', modified_at: '2026-02-01T00:00:00.000Z' },
                press_pecho: { id: 'press_pecho', name: 'No debe pisar base', modified_at: '2030-01-01T00:00:00.000Z' }
            },
            machines: {
                hammer_strength: { id: 'hammer_strength', name: 'No debe pisar base', modified_at: '2030-01-01T00:00:00.000Z' },
                custom_polea: { id: 'custom_polea', name: 'Polea', modified_at: '2026-02-01T00:00:00.000Z' }
            }
        }
    );
    assert.equal(merged.exercises.custom_press.name, 'Nuevo');
    assert.equal(merged.exercises.local_only.name, 'Local');
    assert.equal(merged.exercises.press_pecho, undefined);
    assert.equal(merged.machines.hammer_strength, undefined);
    assert.equal(merged.machines.custom_polea.name, 'Polea');
});

console.log(`Schema v4 y catálogos: ${passed}/9 superados`);

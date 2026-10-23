// F2: identidad de variantes = ejercicio canónico + máquina normalizada.
import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; },
    clear: () => Object.keys(storage).forEach((key) => delete storage[key])
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };
globalThis.document = {
    body: { className: 'dark' },
    getElementById: () => null,
    querySelector: () => null,
    addEventListener: () => {}
};

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const {
    normalizeCatalogKey,
    buildVariantKey,
    buildVariantKeyForExercise,
    normalizeVariantKey
} = await import(moduleUrl('exerciseCatalog.js'));
const { analytics } = await import(moduleUrl('analytics.js'));

let passed = 0;
const test = (name, fn) => {
    try {
        fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

console.log('--- F2: identidad de variantes ---');

test('normaliza acentos y separadores igual', () => {
    assert.equal(normalizeCatalogKey('  Máquina  '), 'maquina');
    assert.equal(normalizeCatalogKey('Maquina'), normalizeCatalogKey('Máquina'));
    assert.equal(normalizeCatalogKey('Hammer Strength'), 'hammer_strength');
});

test('Máquina y Maquina producen la misma clave', () => {
    const a = buildVariantKey('press_pecho', { equipment_csv_name: 'Máquina' });
    const b = buildVariantKey('press_pecho', { equipment_csv_name: 'Maquina' });
    assert.equal(a, b);
});

test('General, vacío y Sin máquina se unifican', () => {
    const keys = [
        buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: 'General' }),
        buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: '' }),
        buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: 'Sin máquina' }),
        buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: 'Sin maquina' })
    ];
    assert.deepEqual(new Set(keys), new Set(['press_pecho']));
});

test('Ad-hoc se separa como sin_asignar', () => {
    const adHoc = buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: 'Ad-hoc' });
    const general = buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: 'General' });
    assert.equal(adHoc, 'press_pecho-sin_asignar');
    assert.notEqual(adHoc, general);
});

test('Ad-hoc gana a Machine genérica, pero no a una máquina específica', () => {
    assert.equal(buildVariantKeyForExercise({
        exercise_id: 'press_pecho',
        equipment_csv_name: 'Machine',
        machine_name: 'Ad-hoc'
    }), 'press_pecho-sin_asignar');
    assert.equal(buildVariantKeyForExercise({
        exercise_id: 'press_pecho',
        equipment_csv_name: 'Hammer Strength',
        machine_name: 'Ad-hoc'
    }), 'press_pecho-hammer_strength');
});

test('Machine genérica cede ante Hammer Strength específica', () => {
    const key = buildVariantKeyForExercise({
        exercise_id: 'press_pecho',
        equipment_csv_name: 'Machine',
        machine_name: 'Hammer Strength'
    });
    assert.equal(key, 'press_pecho-hammer_strength');
});

test('Hammer y Pure no comparten variante', () => {
    const hammer = buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: 'Hammer Strength' });
    const pure = buildVariantKeyForExercise({ exercise_id: 'press_pecho', equipment_csv_name: 'Pure Strength' });
    assert.notEqual(hammer, pure);
    assert.ok(hammer.includes('hammer_strength'));
    assert.ok(pure.includes('pure_strength'));
});

test('analytics.exerciseKey delega en la misma función', () => {
    const exercise = { exercise_id: 'press_pecho', equipment_csv_name: 'Hammer Strength' };
    assert.equal(analytics.exerciseKey(exercise), buildVariantKeyForExercise(exercise));
});

test('distinto exercise_id con mismo canonical_exercise_id comparte variante', () => {
    const a = buildVariantKeyForExercise({
        exercise_id: 'press_pecho-hammer_strength',
        canonical_exercise_id: 'press_pecho',
        equipment_csv_name: 'Hammer Strength'
    });
    const b = buildVariantKeyForExercise({
        exercise_id: 'custom_entry_123',
        canonical_exercise_id: 'press_pecho',
        equipment_csv_name: 'Hammer Strength'
    });
    assert.equal(a, b);
    assert.equal(a, 'press_pecho-hammer_strength');
    assert.equal(analytics.exerciseKey({
        exercise_id: 'custom_entry_123',
        canonical_exercise_id: 'press_pecho',
        equipment_csv_name: 'Hammer Strength'
    }), 'press_pecho-hammer_strength');
});

test('datos antiguos sin canonical_exercise_id usan fallback estable', () => {
    const legacy = { exercise_id: 'press_pecho', equipment_csv_name: 'Hammer Strength' };
    assert.equal(buildVariantKeyForExercise(legacy), buildVariantKeyForExercise({ ...legacy }));
    assert.equal(buildVariantKeyForExercise(legacy), 'press_pecho-hammer_strength');
});

test('catálogo personalizado de máquinas se resuelve por ID', () => {
    const catalogs = {
        exercises: {},
        machines: {
            custom_polea: {
                id: 'custom_polea',
                name: 'Polea custom',
                equipment_csv: 'Polea custom',
                custom: true
            }
        }
    };
    const exercise = { exercise_id: 'jalon_pecho', equipment_csv_name: 'Polea custom' };
    assert.equal(buildVariantKeyForExercise(exercise, catalogs), 'jalon_pecho-custom_polea');
    assert.equal(analytics.exerciseKey(exercise, catalogs), 'jalon_pecho-custom_polea');
});

test('normaliza claves antiguas de temporada', () => {
    assert.equal(normalizeVariantKey('press_pecho-general'), 'press_pecho');
    assert.equal(normalizeVariantKey('press_pecho-sin_maquina'), 'press_pecho');
    assert.equal(normalizeVariantKey('press_pecho-maquina'), 'press_pecho-machine');
    assert.equal(normalizeVariantKey('press_pecho-ad_hoc'), 'press_pecho-sin_asignar');
    assert.equal(normalizeVariantKey('press_pecho-hammer_strength'), 'press_pecho-hammer_strength');
    assert.equal(normalizeVariantKey('clave-desconocida'), 'clave-desconocida');
});

console.log(`Identidad de variantes: ${passed}/12 superados`);

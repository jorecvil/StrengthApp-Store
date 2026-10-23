// F3: alta manual con catálogo, creación de ejercicios/máquinas y corrección de Ad-hoc.
import assert from 'node:assert/strict';

const storage = Object.create(null);
Object.defineProperties(storage, {
    getItem: { value: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
    setItem: { value: (key, value) => { storage[key] = String(value); } },
    removeItem: { value: (key) => { delete storage[key]; } },
    clear: { value: () => Object.keys(storage).forEach((key) => delete storage[key]) }
});
globalThis.localStorage = storage;

const app = { innerHTML: '' };
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => (id === 'app' ? app : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const catalog = await import(moduleUrl('exerciseCatalog.js'));
const { logic } = await import(moduleUrl('logic.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { validate } = await import(moduleUrl('validate.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));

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

const makeDb = () => ({
    schema_version: 4,
    modified_at: '2026-10-23T00:00:00.000Z',
    catalogs: { exercises: {}, machines: {} },
    seasons: {},
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1 },
            sessions: [{
                session_id: 's1',
                title: 'Día 1',
                scheduled_date: null,
                session_completion: { status: 'in_progress', started_at: null, completed_at: null },
                exercises: []
            }]
        }
    }
});

const reset = () => {
    setDb(makeDb());
    setState({ ...getState(), view: 'home', modal: null, form: null, activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: null });
};

console.log('--- F3: alta manual y catálogos ---');

await test('el formulario ofrece catálogo base, Sin máquina y crear nuevo, sin Ad-hoc', async () => {
    reset();
    await logic.addNewExerciseToSession('w1', 's1');
    const form = getState().form;
    assert.equal(form.formId, 'add_exercise');
    const exerciseField = form.fields.find(field => field.name === 'canonical_exercise_id');
    const machineField = form.fields.find(field => field.name === 'machine_key');
    assert.ok(exerciseField.options.some(option => option.value === 'press_pecho'));
    assert.ok(exerciseField.options.some(option => option.value === '__new_exercise__'));
    assert.ok(machineField.options.some(option => option.value === 'general'));
    assert.ok(machineField.options.some(option => option.value === 'hammer_strength'));
    assert.ok(machineField.options.some(option => option.value === '__new_machine__'));
    assert.equal(JSON.stringify(form.fields).includes('Ad-hoc'), false);
});

await test('alta con ejercicio y máquina existentes usa IDs canónicos', async () => {
    reset();
    await logic.addNewExerciseToSession('w1', 's1', {
        canonical_exercise_id: 'press_pecho',
        machine_key: 'hammer_strength',
        planned_sets: '4',
        planned_reps: '8',
        planned_load: '80'
    });
    const session = await logic.getSession('w1', 's1');
    const exercise = session.exercises[0];
    assert.equal(exercise.canonical_exercise_id, 'press_pecho');
    assert.equal(exercise.exercise_id, 'press_pecho-hammer_strength');
    assert.equal(exercise.name, 'Press de pecho');
    assert.equal(exercise.machine_name, 'Hammer Strength');
    assert.equal(exercise.equipment_csv_name, 'Hammer Strength');
    assert.equal(exercise.baseline.planned_sets, 4);
    assert.equal(exercise.baseline.planned_reps, 8);
    assert.equal(exercise.baseline.planned_load, 80);
    assert.notEqual(exercise.machine_name, 'Ad-hoc');
});

await test('sin máquina usa general y no inventa una máquina', async () => {
    reset();
    await logic.addNewExerciseToSession('w1', 's1', {
        canonical_exercise_id: 'press_inclinado',
        machine_key: 'general'
    });
    const exercise = (await logic.getSession('w1', 's1')).exercises[0];
    assert.equal(exercise.exercise_id, 'press_inclinado');
    assert.equal(exercise.machine_name, 'Sin máquina');
    assert.equal(exercise.equipment_csv_name, '');
    assert.equal(catalog.buildVariantKeyForExercise(exercise), 'press_inclinado');
});

await test('ejercicio + máquina repetidos en la sesión no se duplican', async () => {
    reset();
    const input = { canonical_exercise_id: 'press_pecho', machine_key: 'hammer_strength' };
    await logic.addNewExerciseToSession('w1', 's1', input);
    await assert.rejects(() => logic.addNewExerciseToSession('w1', 's1', input), /ya están en la sesión/);
    assert.equal((await logic.getSession('w1', 's1')).exercises.length, 1);
});

await test('crear ejercicio nuevo normaliza, reutiliza y persiste en catálogos', () => {
    reset();
    const db = getDb();
    const first = catalog.createCustomExercise('Press banca custom', 'pecho', 'empuje', db.catalogs);
    const second = catalog.createCustomExercise('  Press Banca Custom  ', 'pecho', 'empuje', db.catalogs);
    assert.equal(first.created, true);
    assert.equal(first.entry.id, 'custom_press_banca_custom');
    assert.equal(second.created, false);
    assert.equal(second.entry.id, first.entry.id);
    assert.equal(db.catalogs.exercises[first.entry.id].name, 'Press banca custom');
    assert.ok(catalog.listExerciseCatalog(db.catalogs).some(entry => entry.id === first.entry.id));
});

await test('crear máquina nueva normaliza, reutiliza y persiste en catálogos', () => {
    reset();
    const db = getDb();
    const first = catalog.createCustomMachine('Polea custom', db.catalogs);
    const second = catalog.createCustomMachine('polea custom', db.catalogs);
    assert.equal(first.created, true);
    assert.equal(first.entry.id, 'custom_polea_custom');
    assert.equal(second.created, false);
    assert.equal(second.entry.id, first.entry.id);
    assert.equal(db.catalogs.machines[first.entry.id].equipment_csv, 'Polea custom');
    assert.ok(catalog.listMachineCatalog(db.catalogs).some(entry => entry.id === first.entry.id));
});

await test('alta con ejercicio y máquina nuevos usa el catálogo y se reutiliza', async () => {
    reset();
    const db = getDb();
    const exercise = catalog.createCustomExercise('Remo custom', 'espalda', 'traccion', db.catalogs).entry;
    const machine = catalog.createCustomMachine('Máquina custom', db.catalogs).entry;
    const input = { canonical_exercise_id: exercise.id, machine_key: machine.id };
    await logic.addNewExerciseToSession('w1', 's1', input);
    const added = (await logic.getSession('w1', 's1')).exercises[0];
    assert.equal(added.exercise_id, `${exercise.id}-${machine.id}`);
    assert.equal(added.name, 'Remo custom');
    assert.equal(added.machine_name, 'Máquina custom');
    assert.equal(added.equipment_csv_name, 'Máquina custom');
    assert.equal(added.canonical_exercise_id, exercise.id);
    assert.ok(getDb().catalogs.exercises[exercise.id]);
    assert.ok(getDb().catalogs.machines[machine.id]);
});

await test('el flujo "crear ejercicio" vuelve al alta con el nuevo seleccionado', async () => {
    reset();
    await logic.addNewExerciseToSession('w1', 's1', {
        canonical_exercise_id: '__new_exercise__',
        machine_key: 'general',
        planned_sets: '5',
        planned_reps: '6',
        planned_load: '70'
    });
    assert.equal(getState().form.formId, 'create_catalog_exercise');
    await logic.createCatalogExercise({
        weekId: 'w1',
        sessionId: 's1',
        machine_key: 'general',
        planned_sets: '5',
        planned_reps: '6',
        planned_load: '70',
        name: 'Sentadilla custom',
        group: 'piernas',
        pattern: 'sentadilla'
    });
    const form = getState().form;
    assert.equal(form.formId, 'add_exercise');
    assert.equal(form.fields.find(field => field.name === 'canonical_exercise_id').value, 'custom_sentadilla_custom');
    assert.equal(form.fields.find(field => field.name === 'planned_sets').value, '5');
    assert.ok(getDb().catalogs.exercises.custom_sentadilla_custom);
});

await test('el flujo "crear máquina" vuelve al alta con la nueva seleccionada', async () => {
    reset();
    await logic.addNewExerciseToSession('w1', 's1', {
        canonical_exercise_id: 'press_pecho',
        machine_key: '__new_machine__',
        planned_sets: '3',
        planned_reps: '10',
        planned_load: '60'
    });
    assert.equal(getState().form.formId, 'create_catalog_machine');
    await logic.createCatalogMachine({
        weekId: 'w1',
        sessionId: 's1',
        canonical_exercise_id: 'press_pecho',
        planned_sets: '3',
        planned_reps: '10',
        planned_load: '60',
        name: 'Máquina nueva flujo'
    });
    const form = getState().form;
    assert.equal(form.formId, 'add_exercise');
    assert.equal(form.fields.find(field => field.name === 'canonical_exercise_id').value, 'press_pecho');
    assert.equal(form.fields.find(field => field.name === 'machine_key').value, 'custom_maquina_nueva_flujo');
    assert.equal(form.fields.find(field => field.name === 'planned_load').value, '60');
    assert.ok(getDb().catalogs.machines.custom_maquina_nueva_flujo);
});

await test('un Ad-hoc existente se muestra sin asignar y se corrige sin perder series', async () => {
    reset();
    const db = getDb();
    db.weeks.w1.sessions[0].exercises.push({
        exercise_id: 'press_pecho-sin_asignar',
        canonical_exercise_id: 'press_pecho',
        name: 'Press de pecho',
        machine_name: 'Ad-hoc',
        equipment_csv_name: '',
        recommendations: '',
        baseline: { planned_sets: 3, planned_reps: 5, planned_load: 50 },
        override: null,
        execution: { sets: [{ reps: 5, load: 50, rir: 2, set_index: 0 }] },
        completion: { status: 'pending', completed_at: null },
        notes: '',
        modified_at: '2026-10-20T00:00:00.000Z'
    });
    setDb(db);
    assert.equal(catalog.isUnassignedMachine(db.weeks.w1.sessions[0].exercises[0]), true);
    await logic.editExercise('w1', 's1', 'press_pecho-sin_asignar', {
        canonical_exercise_id: 'press_pecho',
        machine_key: 'hammer_strength',
        recommendations: 'Corregido'
    });
    const fixed = (await logic.getSession('w1', 's1')).exercises[0];
    assert.equal(fixed.exercise_id, 'press_pecho-hammer_strength');
    assert.equal(fixed.machine_name, 'Hammer Strength');
    assert.equal(fixed.equipment_csv_name, 'Hammer Strength');
    assert.equal(fixed.execution.sets.length, 1);
    assert.equal(fixed.execution.sets[0].reps, 5);
    assert.equal(fixed.recommendations, 'Corregido');
    assert.equal(catalog.isUnassignedMachine(fixed), false);
});

await test('cambiar a una variante ya existente no sobreescribe series', async () => {
    reset();
    const db = getDb();
    db.weeks.w1.sessions[0].exercises.push({
        exercise_id: 'press_pecho',
        canonical_exercise_id: 'press_pecho',
        name: 'Press de pecho',
        machine_name: 'Sin máquina',
        equipment_csv_name: '',
        execution: { sets: [{ reps: 10, load: 40, set_index: 0 }] },
        completion: { status: 'pending', completed_at: null }
    });
    db.weeks.w1.sessions[0].exercises.push({
        exercise_id: 'press_pecho-sin_asignar',
        canonical_exercise_id: 'press_pecho',
        name: 'Press de pecho',
        machine_name: 'Ad-hoc',
        equipment_csv_name: '',
        execution: { sets: [{ reps: 5, load: 50, set_index: 0 }] },
        completion: { status: 'pending', completed_at: null }
    });
    setDb(db);
    await assert.rejects(() => logic.editExercise('w1', 's1', 'press_pecho-sin_asignar', {
        canonical_exercise_id: 'press_pecho',
        machine_key: 'general'
    }), /ya existe/i);
    assert.equal(db.weeks.w1.sessions[0].exercises[1].execution.sets[0].reps, 5);
});

await test('backup/export/import conserva los catálogos personalizados', async () => {
    reset();
    const db = getDb();
    catalog.createCustomExercise('Ejercicio backup', '', '', db.catalogs);
    catalog.createCustomMachine('Máquina backup', db.catalogs);
    setDb(db);
    const clean = await validate.backupJSON(JSON.stringify({
        backup_meta: { date: '2026-10-23' },
        data: getDb()
    }));
    assert.ok(clean.catalogs.exercises.custom_ejercicio_backup);
    assert.ok(clean.catalogs.machines.custom_maquina_backup);
});

await test('el render del ejercicio muestra la etiqueta Máquina sin asignar', async () => {
    reset();
    const db = getDb();
    db.weeks.w1.sessions[0].exercises.push({
        exercise_id: 'press_pecho-sin_asignar',
        canonical_exercise_id: 'press_pecho',
        name: 'Press de pecho',
        machine_name: 'Ad-hoc',
        equipment_csv_name: '',
        execution: { sets: [] },
        completion: { status: 'pending', completed_at: null }
    });
    setDb(db);
    setState({ ...getState(), view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'press_pecho-sin_asignar' });
    await ui.renderExercise();
    assert.ok(app.innerHTML.includes('Máquina sin asignar'));
    assert.ok(app.innerHTML.includes('Asignar máquina'));
});

console.log(`Alta manual y catálogos: ${passed}/13 superados`);

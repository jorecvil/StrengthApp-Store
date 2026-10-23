// F1: integración del parser tolerante con validate.json y backupJSON.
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
const { validate } = await import(moduleUrl('validate.js'));

const WEEK = {
    week_ref: { week_id: 'w_f1', week_number: 2, source: 'Manual' },
    sessions: [{
        session_id: 's_f1',
        title: 'Día F1',
        exercises: [{
            exercise_id: 'press_pecho',
            name: 'Press de pecho',
            baseline: { planned_sets: 3, planned_reps: 8, planned_load: 60 },
            execution: { sets: [{ reps: 8, load: 60, rir: 2 }] }
        }]
    }]
};

const BACKUP = {
    backup_meta: { date: '2026-10-23', version: '1' },
    data: {
        weeks: {
            w_f1: {
                week: { week_id: 'w_f1', week_number: 2 },
                sessions: [{ session_id: 's1', title: 'Día', exercises: [] }]
            }
        },
        seasons: {}
    }
};

const fenced = (payload) => `Aquí tienes el JSON:\n\n\`\`\`json\n${JSON.stringify(payload)}\n\`\`\`\n\nAvísame si algo falla.`;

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

console.log('--- F1: validación tolerante de importación ---');

await test('semana: JSON puro sigue funcionando', () => {
    const clean = validate.json(JSON.stringify(WEEK));
    assert.equal(clean.week.week_id, 'w_f1');
    assert.equal(clean.sessions.length, 1);
});

await test('semana: acepta BOM', () => {
    const clean = validate.json(`\uFEFF${JSON.stringify(WEEK)}`);
    assert.equal(clean.week.week_id, 'w_f1');
});

await test('semana: conserva canonical_exercise_id', () => {
    const payload = structuredClone(WEEK);
    payload.sessions[0].exercises[0].canonical_exercise_id = 'press_pecho';
    const clean = validate.json(JSON.stringify(payload));
    assert.equal(clean.sessions[0].exercises[0].canonical_exercise_id, 'press_pecho');
});

await test('semana: acepta fences y prosa', () => {
    const clean = validate.json(fenced(WEEK));
    assert.equal(clean.week.week_id, 'w_f1');
    assert.equal(clean.sessions[0].title, 'Día F1');
});

await test('backup: acepta BOM, fences y prosa', async () => {
    const clean = await validate.backupJSON(`\uFEFF${fenced(BACKUP)}`);
    assert.ok(clean.weeks.w_f1);
    assert.equal(clean.skipped_weeks, 0);
});

await test('backup: rechaza weeks vacío', async () => {
    await assert.rejects(
        () => validate.backupJSON(JSON.stringify({ backup_meta: {}, data: { weeks: {} } })),
        /no contiene semanas válidas/i
    );
});

await test('semana: rechaza week_id reservado', () => {
    assert.throws(
        () => validate.json(JSON.stringify({ week_ref: { week_id: '__proto__' }, sessions: [] })),
        /reservado/i
    );
});

await test('semana: rechaza un día con mensaje accionable', () => {
    assert.throws(
        () => validate.json(JSON.stringify({ payload_type: 'session', session: { session_id: 's1' } })),
        /día\/sesión/i
    );
});

await test('semana: rechaza un backup con mensaje accionable', () => {
    assert.throws(
        () => validate.json(JSON.stringify(BACKUP)),
        /backup/i
    );
});

await test('backup: rechaza una semana con mensaje accionable', async () => {
    await assert.rejects(
        () => validate.backupJSON(JSON.stringify(WEEK)),
        /semana/i
    );
});

await test('semana: sigue rechazando week_ref array', () => {
    assert.throws(
        () => validate.json(JSON.stringify({ week_ref: [], sessions: [] })),
        /week_ref.*objeto/i
    );
});

console.log(`Validación tolerante: ${passed}/11 superados`);

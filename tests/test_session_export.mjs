// F5: exportar/importar un día sin tocar la semana de origen.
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
const { logic } = await import(moduleUrl('logic.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { validate } = await import(moduleUrl('validate.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));
const { utils } = await import(moduleUrl('utils.js'));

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

const makeSession = (id = 's1', title = 'Día 1') => ({
    session_id: id,
    title,
    goal_summary: 'Fuerza',
    estimated_duration_min: 60,
    session_completion: { status: 'pending', started_at: null, completed_at: null },
    scheduled_date: '2026-10-24',
    session_notes: 'Nota del día',
    exercises: [{
        exercise_id: 'press_pecho-hammer_strength',
        canonical_exercise_id: 'press_pecho',
        name: 'Press de pecho',
        machine_name: 'Hammer Strength',
        equipment_csv_name: 'Hammer Strength',
        recommendations: 'Controlar bajada',
        baseline: { planned_sets: 3, planned_reps: 8, planned_load: 80 },
        override: null,
        execution: { sets: [{ set_index: 0, reps: 5, load: 80, rir: 2, rir_is_open_ended: false, notes: 'ok' }] },
        completion: { status: 'pending', completed_at: null },
        notes: '',
        modified_at: '2026-10-23T00:00:00.000Z'
    }],
    modified_at: '2026-10-23T00:00:00.000Z'
});

const makeDb = () => ({
    schema_version: 4,
    modified_at: '2026-10-23T00:00:00.000Z',
    catalogs: { exercises: {}, machines: {} },
    seasons: {},
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1, source: 'Manual' },
            sessions: [makeSession('s1', 'Origen')],
            generated_at: '2026-10-23T00:00:00.000Z'
        },
        w2: {
            week: { week_id: 'w2', week_number: 2, source: 'Manual' },
            sessions: [],
            generated_at: '2026-10-23T00:00:00.000Z'
        }
    }
});

const reset = () => {
    setDb(makeDb());
    setState({ ...getState(), view: 'home', modal: null, importPreview: null, importSessionPreview: null, activeWeekId: 'w1', activeSessionId: 's1' });
};

console.log('--- F5: exportación e importación de día ---');

await test('exporta payload_type session con source_week y sin week_ref', async () => {
    reset();
    const payload = await logic.buildSessionExport('w1', 's1');
    assert.equal(payload.payload_type, 'session');
    assert.equal(payload.schema_version, 4);
    assert.equal(payload.source_week.week_id, 'w1');
    assert.equal(payload.source_week.week_number, 1);
    assert.equal(payload.session.session_id, 's1');
    assert.equal(payload.session.exercises[0].canonical_exercise_id, 'press_pecho');
    assert.equal('week_ref' in payload, false);
});

await test('round-trip: exportar, validar e importar conserva ejercicios, series y completion', async () => {
    reset();
    const payload = await logic.buildSessionExport('w1', 's1');
    const clean = validate.sessionPayload(JSON.stringify(payload));
    const sourceBefore = JSON.stringify(getDb().weeks.w1);
    const result = await logic.importSessionIntoWeek(clean.session, 'w2', { scheduledDate: '2026-09-01' });
    const imported = getDb().weeks.w2.sessions.find(s => s.session_id === result.sessionId);
    assert.equal(imported.title, 'Origen');
    assert.equal(imported.scheduled_date, '2026-09-01');
    assert.equal(imported.session_completion.status, 'pending');
    assert.equal(imported.session_notes, 'Nota del día');
    assert.equal(imported.exercises.length, 1);
    assert.equal(imported.exercises[0].canonical_exercise_id, 'press_pecho');
    assert.equal(imported.exercises[0].execution.sets[0].reps, 5);
    assert.equal(imported.exercises[0].execution.sets[0].load, 80);
    assert.equal(imported.exercises[0].completion.status, 'pending');
    assert.equal(JSON.stringify(getDb().weeks.w1), sourceBefore, 'la semana de origen no cambia');
});

await test('el destino por defecto es la semana activa, salvo que sea la de origen', async () => {
    reset();
    const clean = validate.sessionPayload(JSON.stringify(await logic.buildSessionExport('w1', 's1')));
    setState({ ...getState(), activeWeekId: 'w1' });
    await actions.openSessionImportPreview(clean);
    assert.equal(getState().importSessionPreview.targetWeekId, '__new__');

    setState({ ...getState(), activeWeekId: 'w2' });
    await actions.openSessionImportPreview(clean);
    assert.equal(getState().importSessionPreview.targetWeekId, 'w2');
});

await test('cambiar el destino vuelve a modo copia y la fecha es editable', async () => {
    reset();
    const clean = validate.sessionPayload(JSON.stringify(await logic.buildSessionExport('w1', 's1')));
    setState({ ...getState(), activeWeekId: 'w2' });
    await actions.openSessionImportPreview(clean);
    await actions.updateImportSessionField('mode', 'replace');
    assert.equal(getState().importSessionPreview.mode, 'replace');
    await actions.updateImportSessionField('targetWeekId', '__new__');
    assert.equal(getState().importSessionPreview.mode, 'copy');
    await actions.updateImportSessionField('scheduledDate', '2026-12-24');
    assert.equal(getState().importSessionPreview.scheduledDate, '2026-12-24');
});

await test('acepta sessions:[session] y texto con BOM, fences y prosa', async () => {
    reset();
    const payload = await logic.buildSessionExport('w1', 's1');
    const asSessions = validate.sessionPayload(JSON.stringify({ payload_type: 'session', sessions: [payload.session] }));
    assert.equal(asSessions.session.session_id, 's1');

    const wrapped = `\uFEFFAquí tienes el día:\n\n\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\`\n\nFin.`;
    const clean = validate.sessionPayload(wrapped);
    assert.equal(clean.session.title, 'Origen');
    assert.equal(clean.session.exercises[0].name, 'Press de pecho');
});

await test('payload de semana en importación de día indica usar Importar plan', async () => {
    const weekPayload = {
        week: { week_id: 'w9', week_number: 9 },
        sessions: [makeSession('s9')]
    };
    assert.throws(() => validate.sessionPayload(JSON.stringify(weekPayload)), /Importar plan/);
});

await test('payload de backup en importación de día indica usar Backups', async () => {
    assert.throws(() => validate.sessionPayload(JSON.stringify({
        backup_meta: { date: '2026-10-23' },
        data: makeDb()
    })), /Backups/);
});

await test('importar en semana nueva usa max+1 y source Importado', async () => {
    reset();
    const clean = validate.sessionPayload(JSON.stringify(await logic.buildSessionExport('w1', 's1')));
    const result = await logic.importSessionIntoWeek(clean.session, '__new__');
    const week = getDb().weeks[result.weekId];
    assert.equal(result.createdWeek, true);
    assert.equal(week.week.week_number, 3);
    assert.equal(week.week.source, 'Importado');
    assert.equal(week.sessions.length, 1);
    assert.equal(week.sessions[0].title, 'Origen');
});

await test('colisión de session_id crea copia con UUID sin tocar la existente', async () => {
    reset();
    const db = getDb();
    db.weeks.w2.sessions.push(makeSession('s1', 'Destino existente'));
    setDb(db);
    const clean = validate.sessionPayload(JSON.stringify(await logic.buildSessionExport('w1', 's1')));
    const before = JSON.stringify(getDb().weeks.w2.sessions[0]);
    const result = await logic.importSessionIntoWeek(clean.session, 'w2');
    const target = getDb().weeks.w2;
    assert.equal(target.sessions.length, 2);
    assert.notEqual(result.sessionId, 's1');
    assert.equal(target.sessions[0].title, 'Destino existente');
    assert.equal(JSON.stringify(target.sessions[0]), before);
    assert.equal(target.sessions[1].title, 'Origen');
});

await test('reemplazo explícito conserva el session_id del destino y no toca otras sesiones', async () => {
    reset();
    const db = getDb();
    db.weeks.w2.sessions.push(makeSession('s1', 'Destino viejo'));
    db.weeks.w2.sessions.push(makeSession('s2', 'Otra sesión'));
    setDb(db);
    const clean = validate.sessionPayload(JSON.stringify(await logic.buildSessionExport('w1', 's1')));
    const result = await logic.importSessionIntoWeek(clean.session, 'w2', {
        mode: 'replace',
        replaceSessionId: 's1',
        scheduledDate: '2026-11-01'
    });
    const target = getDb().weeks.w2;
    assert.equal(result.sessionId, 's1');
    assert.equal(target.sessions.length, 2);
    assert.equal(target.sessions[0].session_id, 's1');
    assert.equal(target.sessions[0].title, 'Origen');
    assert.equal(target.sessions[0].scheduled_date, '2026-11-01');
    assert.equal(target.sessions[1].title, 'Otra sesión');
    assert.equal(getDb().weeks.w1.sessions[0].title, 'Origen');
});

await test('reemplazar sin sesión de destino falla sin añadir duplicados', async () => {
    reset();
    const clean = validate.sessionPayload(JSON.stringify(await logic.buildSessionExport('w1', 's1')));
    await assert.rejects(() => logic.importSessionIntoWeek(clean.session, 'w2', { mode: 'replace' }), /No existe/);
    assert.equal(getDb().weeks.w2.sessions.length, 0);
});

await test('la fecha vacía borra scheduled_date y source_week inválido no se conserva', async () => {
    reset();
    const payload = await logic.buildSessionExport('w1', 's1');
    payload.source_week = { week_id: '__proto__', week_number: 1 };
    const clean = validate.sessionPayload(JSON.stringify(payload));
    assert.equal(clean.source_week, null);
    const result = await logic.importSessionIntoWeek(clean.session, 'w2', { scheduledDate: null });
    const imported = getDb().weeks.w2.sessions.find(s => s.session_id === result.sessionId);
    assert.equal(imported.scheduled_date, null);
});

utils.flushSave();
console.log(`Exportación/importación de día: ${passed}/12 superados`);

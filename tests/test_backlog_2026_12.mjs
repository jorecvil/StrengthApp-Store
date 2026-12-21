/**
 * ============================================================================
 * REGRESIONES — BACKLOG AUDITORÍA 2026-12 (fases 3-4)
 * ============================================================================
 * S-1  Modal de serie: un único "Guardar" (RIR opcional); tocar de nuevo un
 *      RIR seleccionado lo quita. Sustituye a saveSetWithRIR +
 *      saveSetWithoutRIR (dos CTAs que competían, pedido explícito §4).
 * S-2  IDs internos y jerga fuera de la UI: badge IA → rejilla de
 *      configuración, sin "ID:"/"session_id • title"/"Sesión <id>", confianza
 *      y estados de sesión en español, RPE → RIR.
 * S-7  Calendario: 3 estados únicos (done > overdue > planned) + leyenda.
 * U-11…U-14  Entrada numérica es-ES: coma/punto (parseDecimal), enterkeyhint
 *      + Enter, clamp de rangos con aviso y preservación de completed_at.
 * F-5…F-9  Integridad: remapeo de prioridad en backup/restore, exportación
 *      todos-backups sin nulos, marcador de pérdida sin cuota, timestamps
 *      basura → null y rechazo explícito >50 (sin truncamiento silencioso).
 *
 * Los casos se irán añadiendo aquí conforme se cierren el resto de ítems
 * (mismo patrón que tests/test_audit_2026_12.mjs).
 */
import assert from 'node:assert/strict';

const storage = Object.create(null);
// [AUD26-1/F-7] writeLimit simula cuota llena: setItem lanza QuotaExceededError
// por encima del límite (Infinity = sin límite, como antes).
let writeLimit = Infinity;
// Proxy: Object.keys(localStorage) debe enumerar las claves guardadas
// (backup.list() y backup.auto() dependen de ello) — misma semántica que el
// localStorage real, con el backing `storage` fuera del alcance del enumerado.
globalThis.localStorage = new Proxy(Object.create(null), {
    get: (_target, key) => {
        if (key === 'getItem') return (k) => Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null;
        if (key === 'setItem') return (k, v) => {
            if (String(v).length > writeLimit) {
                const err = new Error('QuotaExceededError');
                err.name = 'QuotaExceededError';
                throw err;
            }
            storage[k] = String(v);
        };
        if (key === 'removeItem') return (k) => { delete storage[k]; };
        if (key === 'clear') return () => { Object.keys(storage).forEach(k => delete storage[k]); };
        if (key === 'key') return (i) => Object.keys(storage)[i] ?? null;
        return storage[key];
    },
    set: (_target, key, value) => { storage[key] = String(value); return true; },
    deleteProperty: (_target, key) => { delete storage[key]; return true; },
    has: (_target, key) => Object.prototype.hasOwnProperty.call(storage, key),
    ownKeys: () => Reflect.ownKeys(storage),
    getOwnPropertyDescriptor: (_target, key) => Object.getOwnPropertyDescriptor(storage, key)
});

const nodes = Object.create(null);
// Sin insertAdjacentHTML: renderSetModal cae al fallback innerHTML y las
// aserciones leen app.innerHTML (mismo patrón que tests/test_ui_p3.mjs).
const app = {
    innerHTML: '',
    addEventListener: () => {},
    classList: { add: () => {}, remove: () => {} }
};
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => id === 'app' ? app : (nodes[id] || null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { restTimer } = await import(moduleUrl('restTimer.js'));
const { getDb, setDb, getState, setState } = await import(moduleUrl('data.js'));
const { utils } = await import(moduleUrl('utils.js'));
const { validate } = await import(moduleUrl('validate.js'));
const { backup } = await import(moduleUrl('backup.js'));
const { logic } = await import(moduleUrl('logic.js'));

// Silenciar efectos de UI (patrón test_audit_2026_12.mjs).
ui.render = async () => {};
ui.toast = () => {};
ui.closeSetModalOverlay = () => {};
ui.patchSetRow = () => {};
ui.syncRenderKey = () => {};
ui.bindTimerBar = () => {};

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

const baseDb = () => ({
    schema_version: 3,
    seasons: {},
    modified_at: '2026-12-05T10:00:00Z',
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1, source: 'Manual' },
            sessions: [{
                session_id: 's1',
                title: 'Día 1',
                session_completion: { status: 'in_progress', started_at: null, completed_at: null },
                exercises: [{
                    exercise_id: 'e1',
                    name: 'Press banca',
                    machine_name: 'General',
                    baseline: { set_plan: [{ reps: 8, load: 80 }] },
                    override: null,
                    execution: { sets: [{ reps: 8, load: 80, rir: 4, rir_is_open_ended: false, notes: '' }] },
                    completion: { status: 'pending', completed_at: null },
                    notes: '',
                    modified_at: '2026-12-05T10:00:00Z'
                }]
            }]
        }
    }
});

const setModalState = () => ({
    ...getState(),
    view: 'session',
    setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 0 },
    selectedRIR: null,
    selectedRIRIsOpenEnded: false
});

const firstSet = () => getDb().weeks.w1.sessions[0].exercises[0].execution.sets[0];

console.log('--- Backlog 2026-12 Fase 3: S-1 un solo guardado (RIR opcional) ---');

await test('el modal tiene un único guardado (saveSet) y ya no "Guardar sin RIR"', async () => {
    setDb(baseDb());
    setState(setModalState());
    await ui.renderSetModal();
    const html = app.innerHTML;
    const saves = html.match(/data-action="saveSet"/g) || [];
    assert.equal(saves.length, 1, 'debe existir exactamente un botón de guardado');
    assert.doesNotMatch(html, /saveSetWithRIR|saveSetWithoutRIR|Guardar sin RIR/, 'los CTAs antigos deben desaparecer');
    assert.match(html, /data-action="closeSetModal"/, 'el Cancelar explícito (U-3) se mantiene');
});

await test('saveSet sin RIR seleccionado persiste rir:null', async () => {
    setDb(baseDb());
    setState({ ...setModalState(), selectedRIR: null, selectedRIRIsOpenEnded: false });
    nodes.modal_reps = { value: '8' };
    nodes.modal_load = { value: '80' };
    nodes.modal_notes = { value: '' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.rir, null, 'sin RIR la serie se guarda con rir null');
    assert.equal(set.rir_is_open_ended, false);
    assert.equal(set.reps, 8);
    assert.equal(set.load, 80);
});

await test('saveSet con RIR seleccionado lo persiste', async () => {
    setDb(baseDb());
    setState({ ...setModalState(), selectedRIR: 2, selectedRIRIsOpenEnded: false });
    nodes.modal_reps = { value: '7' };
    nodes.modal_load = { value: '82.5' };
    nodes.modal_notes = { value: 'buena sensación' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.rir, 2);
    assert.equal(set.load, 82.5);
    assert.equal(set.notes, 'buena sensación');
});

await test('tocar de nuevo un RIR seleccionado lo quita (toggle off)', async () => {
    setDb(baseDb());
    setState({ ...setModalState(), selectedRIR: 3, selectedRIRIsOpenEnded: false });
    const btnSeleccionado = { classList: { contains: () => true, add: () => {}, remove: () => {} }, setAttribute: () => {} };
    await actions.selectRIR(3, false, btnSeleccionado);
    assert.equal(getState().selectedRIR, null, 'el segundo tap debe limpiar la selección');
    assert.equal(getState().selectedRIRIsOpenEnded, false);

    const btnNuevo = { classList: { contains: () => false, add: () => {}, remove: () => {} }, setAttribute: () => {} };
    await actions.selectRIR(1, false, btnNuevo);
    assert.equal(getState().selectedRIR, 1, 'un tap nuevo selecciona');
});

console.log('--- Backlog 2026-12 Fase 3: S-7 calendario (3 estados + tipografía) ---');

const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const cellHtml = (html, date) => {
    const idx = html.indexOf(`data-date="${date}"`);
    assert.notEqual(idx, -1, `debe existir la celda ${date}`);
    // La celda es un <button …>…</button>: tomamos el tramo desde su clase.
    const start = html.lastIndexOf('class="calendar-day', idx);
    const end = html.indexOf('</button>', idx);
    return html.slice(start, end);
};

await test('S-7: cada día luce un único estado de datos (done > vencido > planificado)', async () => {
    const today = new Date();
    const hoy = isoDate(today);
    // Ancla robusta sin depender del día del mes: el último día del mes
    // anterior y sus vecinos (siempre dentro del mes anterior).
    const lastPrev = new Date(today.getFullYear(), today.getMonth(), 0);
    const dOverdue = isoDate(shiftDays(lastPrev, -2)); // pendiente → vencido
    const dDone = isoDate(lastPrev);                    // completada con plan → hecho
    const dUnplanned = isoDate(shiftDays(lastPrev, -1)); // completada sin plan → hecho
    const dPureOverdue = isoDate(shiftDays(lastPrev, -3)); // pendiente sola → vencido puro

    setDb({
        schema_version: 3,
        seasons: {},
        modified_at: '2026-12-05T10:00:00Z',
        weeks: {
            w1: {
                week: { week_id: 'w1', week_number: 1, source: 'Manual' },
                sessions: [
                    // Hoy pendiente → planificado (+ hoy).
                    { session_id: 's1', title: 'Hoy', scheduled_date: hoy, session_completion: { status: 'in_progress', started_at: null, completed_at: null } },
                    // Pendiente en el pasado → vencido.
                    { session_id: 's2', title: 'Sin hacer', scheduled_date: dOverdue, session_completion: { status: 'pending', started_at: null, completed_at: null } },
                    // Completada con plan en el mismo día vencido → hecho gana.
                    { session_id: 's3', title: 'Hecha', scheduled_date: dOverdue, session_completion: { status: 'completed', started_at: dOverdue, completed_at: dOverdue } },
                    // Completada sin plan → también "hecho".
                    { session_id: 's4', title: 'Fuera', scheduled_date: null, session_completion: { status: 'completed', started_at: dUnplanned, completed_at: dUnplanned } },
                    // Completada con plan el último día del mes anterior.
                    { session_id: 's5', title: 'Hecha con plan', scheduled_date: dDone, session_completion: { status: 'completed', started_at: dDone, completed_at: dDone } },
                    // Pendiente sola en el pasado → vencido puro.
                    { session_id: 's6', title: 'Vencida', scheduled_date: dPureOverdue, session_completion: { status: 'pending', started_at: null, completed_at: null } }
                ]
            }
        }
    });

    // Mes actual: la celda de hoy es planificado.
    setState({ ...getState(), view: 'calendar', calendarMonth: { year: today.getFullYear(), month: today.getMonth() }, calendarSelectedDay: null, setModal: null, modal: null });
    await ui.renderCalendar();
    const hoyCell = cellHtml(app.innerHTML, hoy);
    assert.match(hoyCell, /calendar-day planned/, 'hoy pendiente → planned');
    assert.doesNotMatch(hoyCell, /calendar-day done|calendar-day overdue/, 'hoy no debe mezclar estados');

    // Mes anterior: estados vencido/hecho con prioridad y clase única.
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    setState({ ...getState(), calendarMonth: { year: prev.getFullYear(), month: prev.getMonth() } });
    await ui.renderCalendar();
    const html = app.innerHTML;

    const doneCell = cellHtml(html, dOverdue);
    assert.match(doneCell, /calendar-day done/, 'día con sesión completada → done');
    assert.doesNotMatch(doneCell, /calendar-day overdue|calendar-day planned/, 'done tiene prioridad (estado único)');

    const unplannedCell = cellHtml(html, dUnplanned);
    assert.match(unplannedCell, /calendar-day done/, 'completada fuera de plan se integra en done');

    const plannedDoneCell = cellHtml(html, dDone);
    assert.match(plannedDoneCell, /calendar-day done/, 'completada con plan → done');

    const pureOverdueCell = cellHtml(html, dPureOverdue);
    assert.match(pureOverdueCell, /calendar-day overdue/, 'día solo con sesiones vencidas → overdue');
    assert.doesNotMatch(pureOverdueCell, /calendar-day planned|calendar-day done/, 'overdue es estado único');

    assert.doesNotMatch(html, /completed-planned|completed-unplanned/, 'las clases de 4 estados han desaparecido');
    assert.match(html, /legend-dot done/, 'la leyenda muestra el estado hecho');
    assert.doesNotMatch(html, /Fuera de plan<\/span>/, 'la leyenda se queda en 3 estados');
});

console.log('--- Backlog 2026-12 Fase 3: S-2 IDs y jerga fuera de la UI ---');

await test('Ajustes ofrece biblioteca y copias sin descarga de modelo', async () => {
    setDb(baseDb());
    setState({ ...getState(), view:'settings' });
    await ui.renderHome();
    assert.match(app.innerHTML, /settings-grid/);
    assert.match(app.innerHTML, /data-action="openBackups"/);
    assert.match(app.innerHTML, /data-action="library"/);
    assert.doesNotMatch(app.innerHTML, /aiDownload|IA local|toggleSaveVibration|toggleRest/);
    await actions.openSettings('rest');
    await ui.renderHome();
    assert.match(app.innerHTML,/data-action="toggleRest"/);
    assert.doesNotMatch(app.innerHTML,/data-action="openBackups"/);
    await actions.goBack();
    await ui.renderHome();
    assert.equal(getState().view,'settings');
    assert.match(app.innerHTML,/data-page="training"/);
    await actions.openSettings('training');
    await ui.renderHome();
    assert.match(app.innerHTML,/data-action="toggleSaveVibration"/);
    await actions.openSettings('appearance');
    await ui.renderHome();
    assert.match(app.innerHTML,/data-action="toggleTheme"/);
    await actions.openSettings();
});

await test('S-2: la semana no muestra IDs internos y los estados van en español', async () => {
    setDb(baseDb());
    setState({ ...getState(), view: 'week', activeWeekId: 'w1', activeSessionId: null });
    await ui.renderWeek();
    const html = app.innerHTML;
    assert.doesNotMatch(html, /ID:/, 'el id de semana ya no se muestra');
    assert.match(html, /<h3>Día 1<\/h3>/, 'la sesión se etiqueta por su título, sin session_id');
    assert.doesNotMatch(html, /s1\s*•/, 'no queda "session_id • title"');
    assert.match(html, /badge in_progress">En curso<\/span>/, 'el estado se muestra en español');
});

await test('S-2: la sesión se titula con su nombre, no con el id crudo', async () => {
    setDb(baseDb());
    setState({ ...getState(), view: 'session', activeWeekId: 'w1', activeSessionId: 's1' });
    await ui.renderSession();
    const html = app.innerHTML;
    assert.doesNotMatch(html, /Sesión s1/, 'el h3 ya no lleva el id crudo');
    assert.match(html, /<h3>Día 1<\/h3>/);
});

console.log('--- Backlog 2026-12 Fase 4: U-11…U-14 entrada numérica es-ES ---');

await test('U-11: parseDecimal acepta coma o punto y rechaza basura', async () => {
    assert.equal(utils.parseDecimal('72,5'), 72.5);
    assert.equal(utils.parseDecimal('82.5'), 82.5);
    assert.equal(utils.parseDecimal(' 12,5 '), 12.5);
    assert.equal(utils.parseDecimal('80'), 80);
    assert.equal(utils.parseDecimal(72.5), 72.5);
    assert.equal(utils.parseDecimal('abc'), null);
    assert.equal(utils.parseDecimal(''), null);
    assert.equal(utils.parseDecimal(null), null);
});

await test('U-11: validate.number normaliza la coma (ruta Ajustar Plan)', async () => {
    assert.equal(validate.number('72,5', 0, 2000, 'Carga'), 72.5);
    assert.throws(() => validate.number('abc', 0, 2000, 'Carga'), /número válido/);
});

await test('U-11: saveSet persiste coma decimal sin truncar', async () => {
    setDb(baseDb());
    setState(setModalState());
    nodes.modal_reps = { value: '7,5' };
    nodes.modal_load = { value: '82,5' };
    nodes.modal_notes = { value: '' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.reps, 7.5, '"7,5" no debe truncarse a 7');
    assert.equal(set.load, 82.5);
});

await test('U-13: reps y carga fuera de rango se ajustan al rango', async () => {
    setDb(baseDb());
    setState(setModalState());
    nodes.modal_reps = { value: '5000' };
    nodes.modal_load = { value: '9999' };
    nodes.modal_notes = { value: '' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.reps, 200, 'reps se clampa al máximo 200');
    assert.equal(set.load, 2000, 'carga se clampa al máximo 2000 kg');
});

await test('U-13: un valor inválido no se guarda y el modal sigue abierto', async () => {
    setDb(baseDb());
    setState(setModalState());
    nodes.modal_reps = { value: 'abc' };
    nodes.modal_load = { value: '80' };
    nodes.modal_notes = { value: '' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.reps, 8, 'la serie no se toca');
    assert.ok(getState().setModal, 'el modal permanece abierto para corregir');
});

await test('U-14: editar una serie preserva su completed_at original', async () => {
    setDb(baseDb());
    getDb().weeks.w1.sessions[0].exercises[0].execution.sets[0].completed_at = '2026-12-01T10:00:00Z';
    setState(setModalState());
    nodes.modal_reps = { value: '9' };
    nodes.modal_load = { value: '84' };
    nodes.modal_notes = { value: '' };
    await actions.saveSet();
    restTimer.stop();
    const set = firstSet();
    assert.equal(set.reps, 9);
    assert.equal(set.completed_at, '2026-12-01T10:00:00Z', 'la fecha de cierre no se sobrescribe');
});

await test('U-12: el modal usa type=text con enterkeyhint (teclado es-ES)', async () => {
    setDb(baseDb());
    setState(setModalState());
    await ui.renderSetModal();
    const html = app.innerHTML;
    assert.doesNotMatch(html, /type="number"/, 'los inputs ya no son type=number');
    assert.match(html, /id="modal_reps"[^>]*enterkeyhint="next"/);
    assert.match(html, /id="modal_load"[^>]*enterkeyhint="go"/);
});

console.log('--- Backlog 2026-12 Fase 4: F-5…F-9 integridad de datos ---');

await test('F-5: backupJSON remapea claves legacy de prioridad y normaliza catálogos', async () => {
    const payload = {
        export_meta: { created_at: '2026-12-01T00:00:00.000Z', version: '4', total_backups: 1 },
        backups: [{
            timestamp: '2026-12-01T00:00:00.000Z',
            data: {
                schema_version: 4,
                weeks: {
                    w1: {
                        week: { week_id: 'w1', week_number: 1 },
                        sessions: [{
                            session_id: 's1', title: 'Día 1',
                            exercises: [{ exercise_id: 'press_pecho', name: 'Press banca', machine_name: 'General' }]
                        }]
                    }
                },
                seasons: {
                    season1: {
                        season_id: 'season1', name: 'T', start_date: '2026-01-01', end_date: null,
                        priority_exercise_keys: ['press_pecho-general'],
                        created_at: '2026-01-01T00:00:00.000Z', modified_at: '2026-01-01T00:00:00.000Z'
                    }
                }
            }
        }]
    };
    const result = await validate.backupJSON(JSON.stringify(payload));
    assert.deepEqual(result.seasons.season1.priority_exercise_keys, ['press_pecho'], 'la clave legacy se remapea a la nueva');
    assert.deepEqual(result.catalogs, { exercises: {}, machines: {} }, 'catálogos normalizados');
});

await test('F-6: backupJSON escanea backups[] y usa el primero legible con semanas', async () => {
    const payload = {
        export_meta: { created_at: '2026-12-01T00:00:00.000Z', version: '4', total_backups: 2 },
        backups: [
            { timestamp: 't-reciente', data: null },
            { timestamp: 't-sano', data: { schema_version: 4, weeks: { w9: { week: { week_id: 'w9', week_number: 9 }, sessions: [] } } } }
        ]
    };
    const result = await validate.backupJSON(JSON.stringify(payload));
    assert.ok(result.weeks.w9, 'usa la copia sana cuando la más reciente es null');

    const todoRoto = {
        export_meta: { created_at: '2026-12-01T00:00:00.000Z', version: '4', total_backups: 1 },
        backups: [{ timestamp: 't', data: null }]
    };
    await assert.rejects(() => validate.backupJSON(JSON.stringify(todoRoto)), /no contiene semanas válidas/);
});

await test('F-6: downloadAll omite copias ilegibles y las cuenta en export_meta', async () => {
    const { BACKUP_PREFIX } = await import(moduleUrl('config.js'));
    storage[`${BACKUP_PREFIX}2026-12-02T00:00:00.000Z`] = '{basura corrupta';
    storage[`${BACKUP_PREFIX}2026-12-01T00:00:00.000Z`] = JSON.stringify({ schema_version: 4, weeks: {}, seasons: {} });
    const originalDownload = utils.download;
    let captured = null;
    utils.download = async (data) => { captured = data; };
    try {
        const ok = await backup.downloadAll();
        assert.ok(ok, 'exporta aunque la copia más reciente sea ilegible');
    } finally {
        utils.download = originalDownload;
        delete storage[`${BACKUP_PREFIX}2026-12-02T00:00:00.000Z`];
        delete storage[`${BACKUP_PREFIX}2026-12-01T00:00:00.000Z`];
    }
    assert.equal(captured.backups.length, 1, 'el archivo solo lleva copias sanas');
    assert.equal(captured.export_meta.unreadable_skipped, 1, 'los ilegibles se cuentan');
    assert.equal(captured.backups[0].timestamp, '2026-12-01T00:00:00.000Z');
});

await test('F-7: sin cuota para la copia se deja marcador __corrupt__ y se retira el blob', async () => {
    const { STORE_KEY } = await import(moduleUrl('config.js'));
    writeLimit = 50000; // la copia grande (200 KB) no cabe; el marcador (~2 KB) sí
    storage[STORE_KEY] = '{basura' + 'x'.repeat(200000);
    try {
        const loaded = utils.load();
        assert.deepEqual(Object.keys(loaded.weeks || {}), [], 'arranca con BD vacía');
        const corruptKeys = Object.keys(storage).filter(k => k.includes('__corrupt__'));
        assert.equal(corruptKeys.length, 1, 'queda marcador visible de la pérdida');
        assert.match(storage[corruptKeys[0]], /^CORRUPTO/);
        assert.equal(storage[STORE_KEY], undefined, 'el blob corrupto se retira');
    } finally {
        writeLimit = Infinity;
        Object.keys(storage).filter(k => k.includes('__corrupt__') || k === STORE_KEY).forEach(k => delete storage[k]);
    }
});

await test('F-8: timestamps basura se normalizan a null al sanear', async () => {
    const week = validate.sanitizeWeekObject({
        week: { week_id: 'w8', week_number: 1, modified_at: 'no-es-fecha' },
        sessions: [{
            session_id: 's8', title: 'Día',
            session_completion: { status: 'completed', started_at: 'basura', completed_at: '2026-12-01T10:00:00.000Z' },
            modified_at: 'basura-sesion', // [REVISIÓN Chew] F-8 también a nivel sesión
            exercises: [{
                exercise_id: 'e8', name: 'Ej',
                execution: { sets: [{ reps: 8, load: 80, completed_at: 'tampoco-es-fecha' }] },
                completion: { status: 'completed', completed_at: 'mu' },
                modified_at: 'x'
            }]
        }, {
            session_id: 's8b', title: 'Día 2',
            modified_at: '2026-12-01T08:00:00.000Z', // válido: se conserva
            exercises: []
        }]
    });
    const s = week.sessions[0];
    assert.equal(s.session_completion.started_at, null, 'started_at basura → null');
    assert.equal(s.session_completion.completed_at, '2026-12-01T10:00:00.000Z', 'los timestamps válidos se conservan');
    assert.equal(s.modified_at, null, '[REVISIÓN Chew] modified_at basura de sesión → null');
    assert.equal(week.sessions[1].modified_at, '2026-12-01T08:00:00.000Z', '[REVISIÓN Chew] modified_at válido de sesión se conserva');
    const ex = s.exercises[0];
    assert.equal(ex.completion.completed_at, null);
    assert.equal(ex.execution.sets[0].completed_at, null);
    assert.notEqual(week.week.modified_at, 'no-es-fecha', 'la semana cae al default, no a la basura');
});

await test('F-9: >50 sesiones/ejercicios/series se rechaza explícitamente (sin truncar)', async () => {
    const manySessions = Array.from({ length: 51 }, (_, i) => ({ session_id: `s${i}`, title: 'T' }));
    assert.throws(() => validate.sanitizeWeekObject({ week: { week_id: 'w', week_number: 1 }, sessions: manySessions }), /demasiadas sesiones/);

    const manyExercises = Array.from({ length: 51 }, (_, i) => ({ exercise_id: `e${i}`, name: 'E' }));
    assert.throws(() => validate.sanitizeWeekObject({
        week: { week_id: 'w', week_number: 1 },
        sessions: [{ session_id: 's', exercises: manyExercises }]
    }), /demasiados ejercicios/);

    const manySets = Array.from({ length: 51 }, () => ({ reps: 8, load: 80 }));
    assert.throws(() => validate.sanitizeWeekObject({
        week: { week_id: 'w', week_number: 1 },
        sessions: [{ session_id: 's', exercises: [{ exercise_id: 'e', name: 'E', execution: { sets: manySets } }] }]
    }), /demasiadas series/);

    const fronteira = validate.sanitizeWeekObject({
        week: { week_id: 'w', week_number: 1 },
        sessions: Array.from({ length: 50 }, (_, i) => ({ session_id: `s${i}`, title: 'T' }))
    });
    assert.equal(fronteira.sessions.length, 50, 'la frontera (50) se acepta');
});

console.log('--- Backlog 2026-12 Fase 4: U-4/U-9/U-10/U-15/M-5 accesibilidad ---');

await test('U-9a/U-9c: el timer no anuncia por segundo y el toast nace vacío', async () => {
    const bar = ui.renderTimerBar();
    assert.match(bar, /role="timer"/, 'la barra sigue siendo role=timer');
    assert.doesNotMatch(bar, /aria-live/, 'role=timer ya trae live implícito off: el polite explícito anunciaba la cuenta atrás cada segundo');
    const fs = await import('node:fs/promises');
    const indexHtml = await fs.readFile(new URL('../www/index.html', import.meta.url), 'utf8');
    assert.match(indexHtml, /<div id="toast" role="status" aria-live="polite"><\/div>/, '#toast sin texto fantasma "Notificación"');
});

await test('U-4/U-9b/U-15: diálogo de serie, filas de grid y pares label/for', async () => {
    const fs = await import('node:fs/promises');
    const src = await fs.readFile(new URL('../www/js/ui.js', import.meta.url), 'utf8');
    // U-4: semántica de diálogo + título + foco programable.
    assert.match(src, /class="modal-content" role="dialog" aria-modal="true" aria-labelledby="set_modal_title" tabindex="-1"/);
    assert.match(src, /<h3 id="set_modal_title">/);
    const rirPressed = (src.match(/data-action="selectRIR"[^>]*aria-pressed="/g) || []).length;
    assert.equal(rirPressed, 6, 'los 6 botones RIR exponen aria-pressed');
    const actionsSrc = await fs.readFile(new URL('../www/js/actions.js', import.meta.url), 'utf8');
    assert.match(actionsSrc, /focus\(\{ preventScroll: true \}\)/, 'al abrir, el foco entra en el diálogo sin abrir el teclado');
    assert.match(actionsSrc, /setAttribute\('aria-pressed', 'false'\)/, 'selectRIR resetea aria-pressed en todos los botones');
    assert.match(actionsSrc, /setAttribute\('aria-pressed', 'true'\)/, 'selectRIR marca aria-pressed en el elegido (parcheo en sitio)');
    // U-9b: el grid agrupa celdas en filas ARIA reales.
    assert.match(src, /class="calendar-row" role="row"/);
    assert.match(src, /role="gridcell"/);
    assert.match(src, /rowsHtml\.join\(''\)/);
    // U-15: pares for/id en los campos hermanos (los envoltorios ya asocian solos).
    assert.match(src, /for="modal_reps"/);
    assert.match(src, /for="modal_load"/);
    assert.match(src, /for="modal_notes"/);
    const daySrc=await fs.readFile(new URL('../www/js/dayView.js', import.meta.url), 'utf8');
    assert.match(daySrc, /for="session_notes_input"/);
    assert.match(daySrc, /id="session_notes_input"/);
    assert.match(src, /for="ex_notes_input"/);
    assert.match(src, /aria-labelledby="rir_group_label"/, 'el grupo RIR se etiqueta por referencia');
});

await test('U-10/M-5: tokens AA y insets laterales en el CSS', async () => {
    const fs = await import('node:fs/promises');
    const css = await fs.readFile(new URL('../www/css/styles.css', import.meta.url), 'utf8');
    assert.match(css, /--accent-text: #191c1b/, 'oscuro: tinta oscura sobre acento claro (7,76:1)');
    assert.doesNotMatch(css, /--text-muted: #65706c/, 'el muted claro (4,47:1) ya no existe');
    assert.doesNotMatch(css, /--text-sub: #789088/, 'el sub-texto oscuro (4,25:1) ya no existe');
    assert.doesNotMatch(css, /--text-sub: #8c9892/, 'el sub-texto claro (2,60:1) ya no existe');
    assert.doesNotMatch(css, /--accent: #b7793e/, 'el acento claro (3,61:1 con blanco) ya no existe');
    assert.match(css, /padding-left: max\(0px, env\(safe-area-inset-left\)\)/, 'M-5: inset lateral izquierdo');
    assert.match(css, /padding-right: max\(0px, env\(safe-area-inset-right\)\)/, 'M-5: inset lateral derecho');
});

console.log('--- Backlog 2026-12 U-8: durabilidad del timer de descanso ---');

const { REST_TIMER_KEY, wakeLock } = await import(moduleUrl('config.js'));

await test('U-8a: start() persiste {endsAt,duration} y stop() limpia la clave', async () => {
    restTimer.stop(); // estado limpio
    assert.equal(localStorage.getItem(REST_TIMER_KEY), null, 'sin timer, sin clave persistida');
    restTimer.start(90);
    const raw = localStorage.getItem(REST_TIMER_KEY);
    assert.ok(raw, 'start() deja el descanso persistido');
    const saved = JSON.parse(raw);
    assert.equal(saved.duration, 90);
    assert.equal(saved.paused, false);
    assert.ok(saved.endsAt > Date.now() + 85 * 1000, 'endsAt = ahora + duración');
    restTimer.stop();
    assert.equal(localStorage.getItem(REST_TIMER_KEY), null, 'stop() limpia la clave');
});

await test('U-8b: restore() rearma un descanso pendiente tras un cierre del proceso', async () => {
    restTimer.stop();
    const endsAt = Date.now() + 60 * 1000;
    localStorage.setItem(REST_TIMER_KEY, JSON.stringify({ endsAt, duration: 90, paused: false, remaining: 60 }));
    restTimer.restore();
    const t = restTimer.get();
    assert.equal(t.running, true, 'el timer rearma al cargar');
    assert.equal(t.paused, false);
    assert.ok(t.remaining >= 58 && t.remaining <= 60, `remaining ≈ 60 (obtenido ${t.remaining})`);
    restTimer.stop();
    assert.equal(restTimer.get().running, false);
});

await test('U-8c: restore() limpia en silencio un descanso vencido durante la ausencia', async () => {
    restTimer.stop();
    localStorage.setItem(REST_TIMER_KEY, JSON.stringify({ endsAt: Date.now() - 5000, duration: 90, paused: false, remaining: 0 }));
    restTimer.restore();
    const t = restTimer.get();
    assert.equal(t.running, false, 'vencido fuera: no se rearma');
    assert.equal(localStorage.getItem(REST_TIMER_KEY), null, 'la clave vencida se limpia');
});

await test('U-8d: restore() conserva un descanso pausado con su remaining', async () => {
    restTimer.stop();
    localStorage.setItem(REST_TIMER_KEY, JSON.stringify({ endsAt: Date.now() + 42 * 1000, duration: 120, paused: true, remaining: 42 }));
    restTimer.restore();
    const t = restTimer.get();
    assert.equal(t.running, true);
    assert.equal(t.paused, true, 'sigue pausado: el usuario retoma cuando quiera');
    assert.equal(t.remaining, 42);
    restTimer.stop();
});

await test('U-8e: goHome NO cancela el descanso en curso', async () => {
    restTimer.stop();
    restTimer.start(90);
    await actions.goHome();
    assert.equal(restTimer.get().running, true, 'navegar a Home no mata el timer (U-8)');
    restTimer.stop();
});

await test('U-8f: Wake Lock con recuento de referencias (sesión + timer)', async () => {
    // Aislar el recuento: soltar cualquier referencia colgada de tests previos.
    while (wakeLock.refs() > 0) await wakeLock.release();
    wakeLock.lock = null; // sin lock nativo colgado
    let nativeRequests = 0;
    let nativeReleases = 0;
    const fakeLock = { released: false, release: async () => { nativeReleases += 1; } };
    globalThis.navigator.wakeLock = { request: async () => { nativeRequests += 1; return fakeLock; } };
    try {
        await wakeLock.request(); // referencia de "sesión"
        await wakeLock.request(); // referencia de "timer de descanso"
        assert.equal(nativeRequests, 1, 'dos referencias = una sola petición nativa');
        await wakeLock.release(); // suelta el timer…
        assert.equal(nativeReleases, 0, '…pero la sesión aún lo mantiene');
        assert.equal(wakeLock.refs(), 1);
        await wakeLock.release(); // suelta la sesión
        assert.equal(nativeReleases, 1, 'la última referencia sí suelta el cerrojo nativo');
        assert.equal(wakeLock.refs(), 0);
        // reacquire: el navegador soltó el lock al ocultarse; no toca el recuento.
        await wakeLock.request();
        assert.equal(nativeRequests, 2);
        wakeLock.lock = null; // el navegador lo soltó al ocultarse la página
        const refsBefore = wakeLock.refs();
        await wakeLock.reacquire();
        assert.equal(wakeLock.refs(), refsBefore, 'reacquire no altera el recuento');
        assert.equal(nativeRequests, 3, 'reacquire pide el lock de nuevo');
        await wakeLock.release(); // cleanup
        assert.equal(wakeLock.refs(), 0);
    } finally {
        delete globalThis.navigator.wakeLock;
    }
});

await test('U-8g: la barra de descanso es única y vive a nivel de app', async () => {
    const fs = await import('node:fs/promises');
    const src = await fs.readFile(new URL('../www/js/ui.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /\$\{ui\.renderTimerBar\(\)\}/, 'las vistas ya no incrustan la barra (era 1 de 3 pantallas)');
    assert.match(src, /ensureTimerBar: \(\) => \{/, 'existe el montaje único');
    assert.match(src, /id = 'rest_timer_root'/, 'la barra se monta fuera de #app, en <body>');
    assert.match(src, /document\.body\.appendChild\(root\)/);
    assert.match(src, /ui\.ensureTimerBar\(\);\s*\n\s*ui\.bindTimerBar\(\);/, 'bindDelegated monta y suscribe la barra al arrancar');
    const appSrc = await fs.readFile(new URL('../www/js/app.js', import.meta.url), 'utf8');
    assert.match(appSrc, /restTimer\.restore\(\)/, 'el arranque rearma el descanso persistido');
    assert.doesNotMatch(appSrc, /wakeLock\.request\(\)/, 'visibilitychange usa reacquire (sin referencias fantasma)');
    assert.match(appSrc, /wakeLock\.reacquire\(\)/);
});

await test('U-8h [REVISIÓN Chew]: el readquire del wakeLock se gatea en refs(), no en el timer', async () => {
    const fs = await import('node:fs/promises');
    const appSrc = await fs.readFile(new URL('../www/js/app.js', import.meta.url), 'utf8');
    // Sólo código: las líneas de comentario se descartan para que una
    // mención en un comentario no rompa la aserción.
    const code = appSrc.split('\n').filter((line) => !line.trim().startsWith('//')).join('\n');
    assert.match(code, /wakeLock\.refs\(\) > 0/, 'el gate es wakeLock.refs() > 0');
    assert.doesNotMatch(code, /restTimer\.isActive\(\)/, 'ya no se gatea en el timer: sesión sola también readquire');
    assert.match(code, /wakeLock\.reacquire\(\)/, 'seguimos usando reacquire (sin referencias fantasma)');
});

console.log('--- Backlog 2026-12 S-6: pantalla de ejercicio simplificada ---');

await test('S-6a: la pantalla de ejercicio ya no arrastra Ajustar Plan ni 🗑/⧉ por fila', async () => {
    const fs = await import('node:fs/promises');
    const src = await fs.readFile(new URL('../www/js/ui.js', import.meta.url), 'utf8');
    assert.doesNotMatch(src, /ov_sets/, 'los 3 inputs de Ajustar Plan salieron de la pantalla');
    assert.doesNotMatch(src, /⚙️ Ajustar Plan/, 'el <details> de Ajustar Plan ya no existe');
    assert.doesNotMatch(src, /title="Eliminar serie"/, '🗑 por fila eliminado (vive en el modal de serie)');
    assert.doesNotMatch(src, /title="Duplicar serie"/, '⧉ por fila eliminado (vive en el modal de serie)');
    assert.match(src, /deleteSetFromModal/, 'el modal de serie tiene su 🗑');
    assert.match(src, /duplicateSetFromModal/, 'el modal de serie tiene su ⧉');
});

await test('S-6b: el modal de edición incluye el plan prellenado con el vigente', async () => {
    setDb(baseDb());
    setState({ ...getState(), view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1' });
    let captured = null;
    const originalOpenForm = ui.openForm;
    ui.openForm = async (opts) => { captured = opts; };
    try {
        await actions.editExercise();
    } finally {
        ui.openForm = originalOpenForm;
    }
    assert.equal(captured.formId, 'edit_exercise');
    const fields = Object.fromEntries((captured.fields || []).map(f => [f.name, f]));
    assert.ok(fields.plan_sets, 'el formulario trae el campo de series del plan');
    assert.ok(fields.plan_reps, 'el formulario trae el campo de reps del plan');
    assert.ok(fields.plan_load, 'el formulario trae el campo de kg del plan');
    // baseDb: 1 serie planificada 8×80.
    assert.equal(String(fields.plan_sets.value), '1');
    assert.equal(String(fields.plan_reps.value), '8');
    assert.equal(String(fields.plan_load.value), '80');
});

await test('S-6c: guardar el formulario aplica el override del plan', async () => {
    setDb(baseDb());
    const calls = [];
    const originalEdit = logic.editExercise;
    const originalOverride = logic.applyFlatOverride;
    logic.editExercise = async (...args) => { calls.push(['edit', args]); };
    logic.applyFlatOverride = async (...args) => { calls.push(['override', args]); };
    try {
        await actions.submitForm('edit_exercise', {
            weekId: 'w1', sessionId: 's1', exerciseId: 'e1',
            canonical_exercise_id: 'e1', machine_key: 'general',
            plan_sets: 3, plan_reps: 5, plan_load: 100,
            recommendations: ''
        });
    } finally {
        logic.editExercise = originalEdit;
        logic.applyFlatOverride = originalOverride;
    }
    assert.equal(calls.length, 2, 'editExercise + applyFlatOverride (un solo gesto)');
    assert.equal(calls[0][0], 'edit');
    assert.equal(calls[1][0], 'override');
    assert.deepEqual(calls[1][1].slice(3), [3, 5, 100], 'el plan llega completo al override');
});

await test('S-6d: el modal de serie muestra 🗑/⧉ salvo en sesión completada', async () => {
    setDb(baseDb());
    setState(setModalState());
    await ui.renderSetModal();
    assert.match(app.innerHTML, /deleteSetFromModal/, 'serie gestionable: 🗑 en el modal');
    assert.match(app.innerHTML, /duplicateSetFromModal/, 'serie gestionable: ⧉ en el modal');

    const dbLocked = baseDb();
    dbLocked.weeks.w1.sessions[0].session_completion.status = 'completed';
    setDb(dbLocked);
    setState(setModalState());
    await ui.renderSetModal();
    assert.doesNotMatch(app.innerHTML, /deleteSetFromModal/, 'sesión completada: solo consulta');
    assert.doesNotMatch(app.innerHTML, /duplicateSetFromModal/, 'sesión completada: solo consulta');
});

await test('S-6e [REVISIÓN Chew]: en sesión completada las notas/recomendaciones siguen legibles (solo-lectura)', async () => {
    const setStateExercise = () => setState({ ...getState(), view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1' });

    // Sesión completada: el dato NO se pierde de vista — el cuadro fusionado
    // (notas y recomendaciones en un único campo de solo-lectura) se renderiza
    // escapado, no se oculta la tarjeta entera.
    const dbLocked = baseDb();
    const exLocked = dbLocked.weeks.w1.sessions[0].exercises[0];
    exLocked.recommendations = 'Bajar el codo 10°';
    exLocked.notes = 'Hombro derecho incómodo <en la serie 3>';
    dbLocked.weeks.w1.sessions[0].session_completion.status = 'completed';
    setDb(dbLocked);
    setStateExercise();
    await ui.renderExercise();
    assert.match(app.innerHTML, /Hombro derecho incómodo &lt;en la serie 3&gt;/, 'notas visibles y escapadas en modo consulta');
    assert.match(app.innerHTML, /openExerciseHistory/, 'el botón Historial sigue accesible');
    assert.doesNotMatch(app.innerHTML, /data-change-action="updateExerciseNote"/, 'sin textarea editable en sesión completada');
    assert.doesNotMatch(app.innerHTML, /data-change-action="updateExerciseRecommendations"/, 'sin textarea editable en sesión completada');

    // Respaldo: sin notas, el cuadro fusionado muestra las recomendaciones (el dato no desaparece).
    const dbFb = baseDb();
    const exFb = dbFb.weeks.w1.sessions[0].exercises[0];
    exFb.recommendations = 'Bajar el codo 10°';
    exFb.notes = '';
    dbFb.weeks.w1.sessions[0].session_completion.status = 'completed';
    setDb(dbFb);
    setStateExercise();
    await ui.renderExercise();
    assert.match(app.innerHTML, /Bajar el codo 10°/, 'sin notas el cuadro fusionado muestra recomendaciones (respaldo)');

    // Sin datos: la tarjeta se conserva con el marcador "—".
    const dbEmpty = baseDb();
    dbEmpty.weeks.w1.sessions[0].session_completion.status = 'completed';
    setDb(dbEmpty);
    setStateExercise();
    await ui.renderExercise();
    assert.match(app.innerHTML, /Notas y recomendaciones/, 'la tarjeta de notas/recomendaciones existe aun vacía');
    assert.match(app.innerHTML, /—/, 'campo vacío → marcador —');

    // Sesión activa: el cuadro fusionado es editable (el cambio es sólo para completadas).
    setDb(baseDb());
    setStateExercise();
    await ui.renderExercise();
    assert.match(app.innerHTML, /data-change-action="updateExerciseNote"/, 'sesión activa: cuadro fusionado editable');
    assert.doesNotMatch(app.innerHTML, /data-change-action="updateExerciseRecommendations"/, 'sesión activa: recomendaciones fundidas en notas (sin cuadro aparte)');
});

await test('S-6f [REVISIÓN Chew]: campos de plan vacíos/iguales ⇒ "sin cambio", sin excepción parcial', async () => {
    const baseValues = {
        weekId: 'w1', sessionId: 's1', exerciseId: 'e1',
        canonical_exercise_id: 'e1', machine_key: 'general',
        recommendations: ''
    };
    const calls = [];
    const toasts = [];
    const originalEdit = logic.editExercise;
    const originalOverride = logic.applyFlatOverride;
    const originalToast = ui.toast;
    logic.editExercise = async (...args) => { calls.push(['edit', args]); };
    logic.applyFlatOverride = async (...args) => { calls.push(['override', args]); };
    ui.toast = (msg) => { toasts.push(msg); };
    try {
        // (a) Los tres campos vacíos (el caso del prellenado vacío:
        // getResolvedPlan → []). Antes: el guard dejaba pasar '' y
        // applyFlatOverride lanzaba tras el éxito parcial de editExercise.
        setDb(baseDb());
        await actions.submitForm('edit_exercise', { ...baseValues, plan_sets: '', plan_reps: '', plan_load: '' });
        assert.equal(calls.filter(c => c[0] === 'override').length, 0, 'campos vacíos: no se aplica override');
        assert.equal(calls.filter(c => c[0] === 'edit').length, 1, 'editExercise sí se aplica');
        assert.ok(!toasts.some(t => t.includes('⚠️')), `sin error confuso: ${JSON.stringify(toasts)}`);

        // (b) Plan incompleto (un campo vacío): tampoco override.
        calls.length = 0; toasts.length = 0;
        await actions.submitForm('edit_exercise', { ...baseValues, plan_sets: '3', plan_reps: '', plan_load: '100' });
        assert.equal(calls.filter(c => c[0] === 'override').length, 0, 'plan incompleto: sin override');
        assert.ok(!toasts.some(t => t.includes('⚠️')), 'sin error confuso');

        // (c) Rellenos pero idénticos al prellenado (baseDb: 1×8×80):
        // no se re-fija un override igual al plan vigente.
        calls.length = 0; toasts.length = 0;
        await actions.submitForm('edit_exercise', { ...baseValues, plan_sets: '1', plan_reps: '8', plan_load: '80' });
        assert.equal(calls.filter(c => c[0] === 'override').length, 0, 'plan sin cambios: no se re-aplica');

        // (d) Rellenos y distintos: el override se aplica (gesto único intacto).
        calls.length = 0; toasts.length = 0;
        await actions.submitForm('edit_exercise', { ...baseValues, plan_sets: '3', plan_reps: '5', plan_load: 100 });
        assert.deepEqual(calls.map(c => c[0]), ['edit', 'override'], 'cambio real de plan: edit + override');
    } finally {
        logic.editExercise = originalEdit;
        logic.applyFlatOverride = originalOverride;
        ui.toast = originalToast;
    }

    // Cadena real (sin mocks de logic): ejercicio SIN plan (getResolvedPlan
    // → []) con campos vacíos ⇒ éxito limpio, nunca "⚠️ Sets debe ser un
    // número válido" después del guardado.
    const dbNoPlan = baseDb();
    const exNoPlan = dbNoPlan.weeks.w1.sessions[0].exercises[0];
    exNoPlan.baseline = null;
    exNoPlan.override = null;
    setDb(dbNoPlan);
    const toasts2 = [];
    const originalToast2 = ui.toast;
    ui.toast = (msg) => { toasts2.push(msg); };
    try {
        await actions.submitForm('edit_exercise', {
            ...baseValues,
            plan_sets: '', plan_reps: '', plan_load: ''
        });
    } finally {
        ui.toast = originalToast2;
    }
    assert.ok(!toasts2.some(t => t.includes('⚠️')), `éxito limpio sin plan prellenado: ${JSON.stringify(toasts2)}`);
    assert.ok(toasts2.some(t => t.includes('Guardado')), 'el guardado se confirma');
});

console.log(`Backlog 2026-12: ${passed} regresiones superadas`);

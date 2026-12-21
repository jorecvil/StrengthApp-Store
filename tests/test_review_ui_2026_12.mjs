/**
 * ============================================================================
 * REGRESIONES — REVISIÓN UI 2026-12 (subagente read-only, verificado por Chew)
 * ============================================================================
 * ALTA-1  Contraste del ✔ de serie sobre COVAE-green: el bloque COVAE final
 *         pisaba background sin declarar color → tinta oscura (#191c1b,
 *         --accent-text en dark) sobre #173d35 = 1.43:1. Fix: token
 *         --covae-on-green (#ffffff) declarado explícitamente → 11.96:1.
 * MEDIA-1 saveSet celebraba un guardado rechazado por el guard F-2 (sesión
 *         completada): cerraba el modal, tachaba la fila, enseñaba "✓ Set
 *         guardado", vibraba y arrancaba el timer aunque la DB no mutara.
 *         Fix: logic.updateSet devuelve booleano y saveSet lo respeta.
 * MEDIA-2 La importación usaba parseFloat crudo ('72,5' → 72) y rangos
 *         divergentes con la edición (reps ≤999 / carga ≤9999, 0 reps
 *         admitido). Fix: utils.parseDecimal + clamp 1-200 / 0-2000 (U-13)
 *         con canal de ajustes visible (toast, nunca silencioso).
 * BAJA    CSS muerto (.ai-badge*, .nav-tile.active) retirado y exportWeek
 *         documentada como huérfana intencional (sin regresión de conducta).
 *
 * Patrón de arnés idéntico a tests/test_backlog_2026_12.mjs.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const storage = Object.create(null);
globalThis.localStorage = new Proxy(Object.create(null), {
    get: (_target, key) => {
        if (key === 'getItem') return (k) => Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null;
        if (key === 'setItem') return (k, v) => { storage[k] = String(v); };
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
const { validate } = await import(moduleUrl('validate.js'));
const { logic } = await import(moduleUrl('logic.js'));

// Silenciar efectos de UI y capturar toasts (patrón test_audit_2026_12.mjs).
const toastCalls = [];
ui.render = async () => {};
ui.toast = (msg) => { toastCalls.push(msg); };
ui.closeSetModalOverlay = () => {};
ui.patchSetRow = () => {};
ui.syncRenderKey = () => {};
ui.bindTimerBar = () => {};

// Espía del timer de descanso: saveSet lo arranca con 90 s al guardar.
const timerStarts = [];
restTimer.start = (secs) => { timerStarts.push(secs); };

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

// ---------------------------------------------------------------------------
// ALTA-1 — contraste del ✔ de serie sobre COVAE-green (cálculo WCAG propio)
// ---------------------------------------------------------------------------
const relLum = (hex) => {
    const c = hex.replace('#', '');
    const full = c.length === 3 ? c.split('').map(ch => ch + ch).join('') : c;
    const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255)
        .map(v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
    const [l1, l2] = [relLum(a), relLum(b)].sort((x, y) => y - x);
    return (l1 + 0.05) / (l2 + 0.05);
};

console.log('--- Revisión UI 2026-12: ALTA-1 contraste COVAE ---');

await test('ALTA-1: el bloque COVAE de .check-btn.done declara color explícito', () => {
    const css = readFileSync(new URL('../www/css/styles.css', import.meta.url), 'utf8');
    const blocks = [...css.matchAll(/button\.check-btn\.done\s*\{[^}]*\}/g)];
    assert.ok(blocks.length >= 2, 'deben existir el bloque base (U-10) y el bloque COVAE final');
    const covae = blocks[blocks.length - 1][0];
    assert.match(covae, /background:\s*var\(--covae-green\)/, 'el último bloque es el COVAE');
    const color = covae.match(/(?<!border-)color:\s*([^;]+);/);
    assert.ok(color, 'el bloque COVAE debe declarar color explícito (sin él heredaba --accent-text)');
});

await test('ALTA-1: contraste ≥4.5:1 (AA) en dark Y light sobre --covae-green', () => {
    const css = readFileSync(new URL('../www/css/styles.css', import.meta.url), 'utf8');
    const rootBlock = css.slice(css.indexOf(':root {'), css.indexOf('body.dark {'));
    const darkStart = css.indexOf('body.dark {');
    const darkBlock = css.slice(darkStart, css.indexOf('\n}', darkStart) + 2);
    const token = (block, name) => {
        const m = block.match(new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{3,8})'));
        return m ? m[1] : null;
    };
    const green = token(rootBlock, 'covae-green');
    assert.ok(green, 'token --covae-green presente en :root');
    assert.equal(token(darkBlock, 'covae-green'), null, 'dark no redefine --covae-green: un solo par resuelto');

    const blocks = [...css.matchAll(/button\.check-btn\.done\s*\{[^}]*\}/g)];
    const covae = blocks[blocks.length - 1][0];
    const colorVal = covae.match(/(?<!border-)color:\s*([^;]+);/)[1].trim();
    let fg = colorVal;
    const varRef = colorVal.match(/var\(--([\w-]+)\)/);
    if (varRef) {
        fg = token(rootBlock, varRef[1]);
        assert.ok(fg, `token ${varRef[1]} resuelto desde :root`);
        assert.equal(token(darkBlock, varRef[1]), null, `${varRef[1]} no se redefine en dark`);
    }
    const ratio = contrast(fg, green);
    assert.ok(ratio >= 4.5, `contraste ${ratio.toFixed(2)}:1 ≥ 4.5:1 (fg ${fg} sobre bg ${green})`);
    // Documenta el bug original: la pareja heredada (tinta oscura sobre verde)
    // fallaba AA en los dos temas.
    assert.ok(contrast('#191c1b', green) < 4.5, 'la pareja rota heredada (#191c1b sobre verde) sigue bajo AA');
});

await test('ALTA-1: CSS muerto retirado (.ai-badge*, .nav-tile.active)', () => {
    const css = readFileSync(new URL('../www/css/styles.css', import.meta.url), 'utf8');
    // Selectores reales (no menciones en comentarios): .ai-badge seguido de
    // '{', '.' o ',' — las reglas estaban en la sección FASE 3.
    assert.doesNotMatch(css, /\.ai-badge\s*[.{,]/, 'reglas .ai-badge* fuera (cero referencias desde S-2)');
    assert.doesNotMatch(css, /\.ai-btn/);
    assert.doesNotMatch(css, /\.nav-tile\.active\s*[,{]/, '.nav-tile.active fuera (ningún JS lo aplica)');
    assert.match(css, /\.card\.active/, '.card.active se conserva (se usa en ui.js)');
});

// ---------------------------------------------------------------------------
// MEDIA-1 — falso éxito al guardar en sesión completada
// ---------------------------------------------------------------------------
const baseDb = (sessionStatus) => ({
    schema_version: 3,
    seasons: {},
    modified_at: '2026-12-06T10:00:00Z',
    weeks: {
        w1: {
            week: { week_id: 'w1', week_number: 1, source: 'Manual' },
            sessions: [{
                session_id: 's1',
                title: 'Día 1',
                session_completion: { status: sessionStatus, started_at: null, completed_at: sessionStatus === 'completed' ? '2026-12-01T10:00:00Z' : null },
                exercises: [{
                    exercise_id: 'e1',
                    name: 'Press banca',
                    machine_name: 'General',
                    baseline: { set_plan: [{ reps: 8, load: 80 }] },
                    override: null,
                    execution: { sets: [{ reps: 8, load: 80, rir: null, rir_is_open_ended: false, notes: '' }] },
                    completion: { status: 'pending', completed_at: null },
                    notes: '',
                    modified_at: '2026-12-06T10:00:00Z'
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

console.log('--- Revisión UI 2026-12: MEDIA-1 saveSet en sesión completada ---');

await test('MEDIA-1: logic.updateSet devuelve false y NO muta una sesión completada', async () => {
    setDb(baseDb('completed'));
    toastCalls.length = 0;
    const result = await logic.updateSet('w1', 's1', 'e1', 0, { reps: 99, load: 200 });
    assert.equal(result, false, 'contrato booleano: guard F-2 → false');
    assert.equal(firstSet().reps, 8, 'la serie no se toca');
    assert.ok(toastCalls.some(t => t.includes('🔒')), 'salta el toast del guard');
});

await test('MEDIA-1: saveSet en sesión completada → modal ABIERTO, sin ✓ ni timer, DB intacta', async () => {
    setDb(baseDb('completed'));
    setState(setModalState());
    nodes.modal_reps = { value: '9' };
    nodes.modal_load = { value: '90' };
    nodes.modal_notes = { value: '' };
    toastCalls.length = 0;
    timerStarts.length = 0;
    await actions.saveSet();
    assert.ok(getState().setModal, 'el modal SIGUE ABIERTO (antes se cerraba mintiendo)');
    assert.ok(!toastCalls.some(t => t.includes('✓ Set guardado')), 'no hay toast de éxito');
    assert.equal(timerStarts.length, 0, 'el timer de 90 s NO arranca');
    assert.ok(toastCalls.some(t => t.includes('🔒')), 'único toast: el del guard F-2');
    assert.equal(firstSet().reps, 8, 'la DB no muta');
    assert.equal(firstSet().load, 80, 'la DB no muta');
});

await test('MEDIA-1: control — en sesión en curso el guardado sigue celebrándose', async () => {
    setDb(baseDb('in_progress'));
    setState(setModalState());
    nodes.modal_reps = { value: '9' };
    nodes.modal_load = { value: '90' };
    nodes.modal_notes = { value: '' };
    toastCalls.length = 0;
    timerStarts.length = 0;
    await actions.saveSet();
    assert.equal(getState().setModal, null, 'el modal se cierra');
    assert.ok(toastCalls.some(t => t.includes('✓ Set guardado')), 'toast de éxito presente');
    assert.deepEqual(timerStarts, [], 'corregir una serie registrada mantiene el descanso');
    firstSet().reps=null;
    setState(setModalState());
    await actions.saveSet();
    assert.deepEqual(timerStarts, [90], 'una serie nueva arranca el descanso de 90 s');
    assert.equal(firstSet().reps, 9, 'la DB muta');
    assert.equal(firstSet().load, 90, 'la DB muta');
});

await test('MEDIA-1: logic.updateSet devuelve true al guardar en sesión en curso', async () => {
    setDb(baseDb('in_progress'));
    const result = await logic.updateSet('w1', 's1', 'e1', 0, { reps: 7 });
    assert.equal(result, true, 'contrato booleano: guardado confirmado → true');
});

// ---------------------------------------------------------------------------
// MEDIA-2 — importación con parseDecimal y rangos alineados a la edición
// ---------------------------------------------------------------------------
const weekFixture = (sets) => validate.sanitizeWeekObject({
    week: { week_id: 'w2', week_number: 2 },
    sessions: [{
        session_id: 's2', title: 'Día',
        exercises: [{ exercise_id: 'e2', name: 'Ej', execution: { sets } }]
    }]
}).sessions[0].exercises[0].execution.sets;

console.log('--- Revisión UI 2026-12: MEDIA-2 importación ---');

await test('MEDIA-2: sanitizeWeekObject parsea coma/punto y clampa al rango de edición', () => {
    validate.takeImportAdjustments(); // canal fresco
    const sets = weekFixture([
        { reps: '72,5', load: '80' },      // '72,5' → 72.5 (antes parseFloat → 72)
        { reps: 500, load: 9999 },         // clamp 200 / 2000 (antes ≤999 / ≤9999)
        { reps: '0', load: '-5' },         // clamp 1 / 0 (antes 0 reps admitido)
        { reps: null, load: null },        // null se conserva
        { reps: 'abc', load: '12,5' }      // basura → null (antes NaN colado)
    ]);
    assert.equal(sets[0].reps, 72.5, "'72,5' se importa como 72.5");
    assert.equal(sets[0].load, 80);
    assert.equal(sets[1].reps, 200, 'reps 500 → clamp 200 (rango de edición U-13)');
    assert.equal(sets[1].load, 2000, 'carga 9999 → clamp 2000 kg');
    assert.equal(sets[2].reps, 1, 'reps 0 → clamp 1');
    assert.equal(sets[2].load, 0, 'carga negativa → clamp 0');
    assert.equal(sets[3].reps, null);
    assert.equal(sets[3].load, null);
    assert.equal(sets[4].reps, null, 'basura → null, no NaN');
    assert.equal(sets[4].load, 12.5);
});

await test('MEDIA-2: cada ajuste queda registrado y el canal se drena', () => {
    validate.takeImportAdjustments(); // canal fresco
    weekFixture([{ reps: 500, load: 9999 }, { reps: '0', load: '-5' }]);
    const adj = validate.takeImportAdjustments();
    assert.equal(adj.length, 4, 'reps 500→200, carga 9999→2000, reps 0→1, carga -5→0');
    assert.ok(adj.some(m => m.includes('reps 500') && m.includes('200')));
    assert.ok(adj.some(m => m.includes('carga 9999') && m.includes('2000')));
    assert.deepEqual(validate.takeImportAdjustments(), [], 'el canal se drena tras leer');
});

await test('MEDIA-2: validate.json (importación de semana) registra los ajustes', () => {
    validate.takeImportAdjustments();
    const weekJson = JSON.stringify({
        week: { week_id: 'w3', week_number: 3 },
        sessions: [{
            session_id: 's3', title: 'T',
            exercises: [{ exercise_id: 'e3', name: 'E', execution: { sets: [{ reps: '72,5', load: 80 }, { reps: 500, load: 80 }] } }]
        }]
    });
    const cleanWeek = validate.json(weekJson);
    const sets = cleanWeek.sessions[0].exercises[0].execution.sets;
    assert.equal(sets[0].reps, 72.5, "'72,5' → 72.5 en la ruta de semana");
    assert.equal(sets[1].reps, 200, 'reps 500 → clamp 200 en la ruta de semana');
    assert.equal(validate.takeImportAdjustments().length, 1, 'un solo ajuste registrado');
});

await test('MEDIA-2: doImport de sesión enseña toast de ajuste antes del preview', async () => {
    setDb(baseDb('in_progress'));
    nodes.jsonInput = {
        value: JSON.stringify({
            session: {
                session_id: 's4', title: 'Día',
                exercises: [{ exercise_id: 'e4', name: 'E', execution: { sets: [{ reps: '72,5', load: 80 }, { reps: 500, load: 80 }] } }]
            }
        })
    };
    toastCalls.length = 0;
    const origPreview = actions.openSessionImportPreview;
    let previewed = null;
    actions.openSessionImportPreview = async (clean) => { previewed = clean; };
    try {
        await actions.doImport();
    } finally {
        actions.openSessionImportPreview = origPreview;
    }
    assert.ok(previewed, 'el preview de sesión se abre');
    assert.equal(previewed.session.exercises[0].execution.sets[0].reps, 72.5, "'72,5' → 72.5 en doImport");
    assert.equal(previewed.session.exercises[0].execution.sets[1].reps, 200, 'reps 500 → 200 en doImport');
    assert.ok(toastCalls.some(t => t.includes('ajustados al rango de edición')), 'toast de aviso visible (clamp no silencioso)');
});

console.log(`\n${passed} regressions pass — revisión UI 2026-12`);
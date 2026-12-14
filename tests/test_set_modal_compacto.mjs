// [SET-MODAL-COMPACTO] Regresiones del modal de serie compacto (2026-12-13).
// Captura de Jorge con la fila RIR desbordada («4+» fuera de la tarjeta) y
// scroll obligatorio en móvil. Cubre:
//   1. La grid RIR permite encoger columnas (minmax) y no desborda.
//   2. Reps y Carga comparten la misma celda de grid (✨ como 3ª columna).
//   3. ✕/🗑/⧉ viven en la fila de título; el Cancelar de ancho completo
//      desaparece pero `data-action="closeSetModal"` se mantiene (U-3).
//   4. Sesión completada: solo lectura (sin 🗑/⧉, con ✕).
//   5. Etiqueta RIR corta; la pista de quitar vive en el `title` del grupo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};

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
const { getState, setState, setDb } = await import(moduleUrl('data.js'));

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

const db = {
    schema_version: 3,
    seasons: {},
    modified_at: '2026-10-22T10:00:00Z',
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
                    modified_at: '2026-10-22T10:00:00Z'
                }]
            }]
        }
    }
};

const setModalState = () => ({
    ...getState(),
    view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1',
    setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 0 },
    selectedRIR: null, selectedRIRIsOpenEnded: false
});

const cssRaw = readFileSync(new URL('../www/css/styles.css', import.meta.url), 'utf8');
// Las aserciones miran reglas CSS, no prosa: un comentario /* ... */ que explique
// un bug puede mencionar literalmente un patrón prohibido (p. ej. repeat(6, 1fr))
// y dar falsos positivos. Se descartan los comentarios antes de comparar.
const css = cssRaw.replace(/\/\*[\s\S]*?\*\//g, '');

console.log('--- Set modal compacto (2026-12-13) ---');

await test('CSS: la grid RIR permite encoger columnas y no desborda', async () => {
    assert.match(css, /\.rir-selector\s*{[^}]*repeat\(6,\s*minmax\(0,\s*1fr\)\)/,
        'la grid RIR debe usar minmax(0,1fr); con repeat(6, 1fr) el «4+» desbordaba la tarjeta (421–475 px)');
    assert.doesNotMatch(css, /repeat\(6,\s*1fr\)/, 'queda algún repeat(6, 1fr) sin minmax');
    assert.match(css, /button\.rir-btn\s*{[^}]*min-width:\s*0/, 'los botones RIR deben poder encoger (min-width: 0)');
});

await test('CSS: Reps y Carga comparten grid de 3 columnas con ✨ de 48 px', async () => {
    assert.match(css, /\.set-modal-fields\s*{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1fr\)\s*48px/s,
        'Reps y Carga deben medir lo mismo: grid 1fr 1fr 48px');
    assert.doesNotMatch(css, /\.set-modal-fields\s*{\s*flex-direction:\s*column/, 'el apilado vertical a ≤360 px debe desaparecer');
});

await test('CSS: el modal de serie tiene padding compacto', async () => {
    assert.match(css, /\.modal-content\[aria-labelledby="set_modal_title"\]\s*{[^}]*padding:\s*14px/,
        'el modal de serie debe usar padding compacto para caber sin scroll');
});

await test('fila de título: ✕ Cancelar + 🗑/⧉ con sus aria-label', async () => {
    setDb(JSON.parse(JSON.stringify(db)));
    setState(setModalState());
    await ui.renderSetModal();
    const html = app.innerHTML;
    assert.match(html, /set-modal-title-row/, 'debe existir la fila de título compacta');
    assert.match(html, /data-action="closeSetModal" aria-label="Cancelar"/, 'el ✕ mantiene el closeSetModal (U-3)');
    assert.match(html, /data-action="deleteSetFromModal" aria-label="Eliminar serie 1"/);
    assert.match(html, /data-action="duplicateSetFromModal" aria-label="Duplicar serie 1"/);
    // Un solo guardado y una sola vez cada acción de gestión (antes vivían
    // también en la fila inferior Eliminar/Duplicar).
    assert.equal((html.match(/data-action="saveSet"/g) || []).length, 1);
    assert.equal((html.match(/data-action="deleteSetFromModal"/g) || []).length, 1);
    assert.equal((html.match(/data-action="duplicateSetFromModal"/g) || []).length, 1);
    assert.doesNotMatch(html, /class="ghost w-full" data-action="closeSetModal"/,
        'el Cancelar de ancho completo desaparece (vive en el ✕ de la fila de título)');
});

await test('sesión completada: solo lectura, con ✕ pero sin 🗑/⧉', async () => {
    const closed = JSON.parse(JSON.stringify(db));
    closed.weeks.w1.sessions[0].session_completion = { status: 'completed', started_at: null, completed_at: '2026-10-22T10:00:00Z' };
    setDb(closed);
    setState(setModalState());
    await ui.renderSetModal();
    const html = app.innerHTML;
    assert.doesNotMatch(html, /deleteSetFromModal/, 'sesión completada: sin 🗑');
    assert.doesNotMatch(html, /duplicateSetFromModal/, 'sesión completada: sin ⧉');
    assert.match(html, /data-action="closeSetModal" aria-label="Cancelar"/, 'sesión completada: el ✕ sigue disponible');
});

await test('etiqueta RIR corta y pista de quitar en el title del grupo', async () => {
    setDb(JSON.parse(JSON.stringify(db)));
    setState(setModalState());
    await ui.renderSetModal();
    const html = app.innerHTML;
    assert.match(html, /¿Cuántas repeticiones te quedaban\? \(RIR · opcional\)</, 'la etiqueta RIR debe ser corta (cabe en 1–2 líneas)');
    assert.doesNotMatch(html, /toca de nuevo para quitarlo\)</, 'la pista larga ya no vive en la etiqueta');
    assert.match(html, /rir-selector"[^>]*title="Toca de nuevo el valor seleccionado para quitarlo"/,
        'la pista de quitar vive en el title del grupo');
});

console.log('Set modal compacto: OK');

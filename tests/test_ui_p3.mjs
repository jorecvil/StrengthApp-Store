import assert from 'node:assert/strict';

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

console.log('--- UI P3: RIR histórico, IA, preview y accesibilidad ---');

await test('RIR 4 histórico marca el botón 4 y no el 4+', async () => {
    setDb(db);
    setState({ ...getState(), setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 0 }, selectedRIR: null, selectedRIRIsOpenEnded: false });
    await ui.renderSetModal();
    const html = app.innerHTML;
    assert.match(html, /class="rir-btn selected"[^>]*data-rir="4" data-rir-open-ended="false"/, 'debe existir y estar seleccionado el 4 histórico');
    assert.doesNotMatch(html, /class="rir-btn selected"[^>]*data-rir="4" data-rir-open-ended="true"/, '4+ no debe marcarse para un RIR 4 histórico');
});

await test('la biblioteca se puede abrir sin esperar a servicios del dispositivo', async () => {
    setDb({ schema_version: 3, seasons: {}, weeks: {}, modified_at: null });
    setState({ ...getState(), view: 'home', aiStatus: 'unknown', aiSupported: false, setModal: null, modal: null });
    await ui.renderHome();
    assert.match(app.innerHTML, /data-action="library"/);
    assert.doesNotMatch(app.innerHTML, /IA no disponible/);
});

await test('el preview lista los ejercicios de cada sesión', async () => {
    setDb({ ...db });
    setState({
        ...getState(),
        view: 'home',
        modal: 'import_preview',
        importPreview: {
            weekNumber: 2,
            source: 'Importado',
            sessions: 1,
            exercises: 1,
            sets: 3,
            sessionTitles: ['Día 1'],
            sessionDetails: [{ title: 'Día 1', exercises: [{ name: 'Press banca', equipment: 'General', sets: 3, reps: 8, load: 80 }] }],
            warnings: ['Equipo desconocido: "Máquina X"']
        }
    });
    await ui.renderModal();
    assert.match(app.innerHTML, /Press banca/);
    assert.match(app.innerHTML, /Equipo desconocido/);
});

await test('la cabecera de semana etiqueta los botones solo-icono', async () => {
    setDb({ ...db });
    setState({ ...getState(), view: 'week', activeWeekId: 'w1', modal: null, importPreview: null, aiStatus: 'unavailable' });
    await ui.renderWeek();
    const html = app.innerHTML;
    assert.match(html, /data-action="toggleTheme"[^>]*aria-label="Cambiar tema"|aria-label="Cambiar tema"[^>]*data-action="toggleTheme"/);
    // [AUD26-1/S-4] El botón "JSON" de la cabecera se retiró (Backups exporta
    // todo; el export por día vive en cada sesión).
    assert.doesNotMatch(html, /data-action="exportWeek"/, 'S-4: sin botón JSON en la cabecera de semana');
    assert.match(html, /data-action="deleteWeek"[^>]*aria-label="Borrar semana"|aria-label="Borrar semana"[^>]*data-action="deleteWeek"/);
});

await test('el modal de serie muestra plan y serie anterior', async () => {
    const clone = JSON.parse(JSON.stringify(db));
    clone.weeks.w1.sessions[0].exercises[0].execution.sets.push({ reps: 8, load: 80, rir: 2, rir_is_open_ended: false, notes: '' });
    setDb(clone);
    setState({ ...getState(), setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 1 }, selectedRIR: null, selectedRIRIsOpenEnded: false });
    await ui.renderSetModal();
    const html = app.innerHTML;
    assert.match(html, /Contexto/);
    assert.match(html, /Plan/);
    assert.match(html, /Serie anterior/);
});

await test('confirm y formulario se pueden cerrar tocando el fondo', async () => {
    assert.match(ui.renderConfirmDialog({ title: 'T', message: 'M', confirmText: 'Sí', cancelText: 'No' }), /data-action="closeModalOnOverlay"/);
    assert.match(ui.renderFormDialog({ title: 'T', fields: [], errors: {} }), /data-action="closeModalOnOverlay"/);
});

await test('la sesión en curso muestra el tiempo transcurrido', async () => {
    const timed = JSON.parse(JSON.stringify(db));
    timed.weeks.w1.sessions[0].session_completion = { status: 'in_progress', started_at: '2026-10-22T08:00:00Z', completed_at: null };
    setDb(timed);
    setState({ ...getState(), view: 'session', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: null });
    await ui.renderSession();
    assert.match(app.innerHTML, /id="session_chrono"/);
    assert.match(app.innerHTML, /Tiempo:/);
});

await test('la sesión deja la exportación fuera de la cabecera estrecha', async () => {
    setDb(JSON.parse(JSON.stringify(db)));
    setState({ ...getState(), view: 'session', activeWeekId: 'w1', activeSessionId: 's1' });
    await ui.renderSession();
    const header = app.innerHTML.split('</header>')[0];
    assert.doesNotMatch(header, /data-action="exportSession"/);
    assert.match(app.innerHTML, /data-action="exportSession"[^>]*>Exportar día<\/button>/);
});

await test('Planes conserva el acceso al calendario con un botón compacto etiquetado', async () => {
    setDb(JSON.parse(JSON.stringify(db)));
    setState({ ...getState(), view: 'planes' });
    await ui.renderPlanes();
    assert.match(app.innerHTML, /class="icon-btn secondary" data-action="openCalendar" aria-label="Abrir calendario"/);
});

await test('cada campo de la fila de serie tiene nombre accesible y el modal agrupa los campos', async () => {
    setDb(JSON.parse(JSON.stringify(db)));
    setState({ ...getState(), view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', setModal: null });
    await ui.renderExercise();
    assert.match(app.innerHTML, /class="flex gap-s set-row-inputs"/);
    assert.match(app.innerHTML, /aria-label="Repeticiones de la serie 1"/);
    assert.match(app.innerHTML, /aria-label="Carga en kg de la serie 1"/);
    setState({ ...getState(), setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 0 } });
    await ui.renderSetModal();
    // [SET-MODAL-COMPACTO] La fila de campos pasó de flex a grid de 3 columnas
    // (Reps | Carga | ✨) para que Reps y Carga midan lo mismo.
    assert.match(app.innerHTML, /class="set-modal-fields"/);
});

await test('series gestionables: 🗑/⧉ viven en el modal de serie (S-6) y la sesión cerrada ofrece reabrir', async () => {
    const clone = () => JSON.parse(JSON.stringify(db));
    const openDb = clone();
    setDb(openDb);
    // [AUD26-1/S-6] La fila de series ya no lleva 🗑/⧉: la gestión de series
    // vive en el modal de la serie.
    setState({ ...getState(), view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', setModal: null, modal: null });
    await ui.renderExercise();
    assert.doesNotMatch(app.innerHTML, /data-action="deleteSet"/, 'la fila de series ya no tiene 🗑 (S-6)');

    // En el modal de serie, con la sesión abierta, sí se puede borrar.
    setState({ ...getState(), view: 'exercise', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: 'e1', setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 0 }, selectedRIR: null, selectedRIRIsOpenEnded: false });
    await ui.renderSetModal();
    assert.match(app.innerHTML, /aria-label="Eliminar serie 1"[^>]*data-action="deleteSetFromModal"|data-action="deleteSetFromModal"[^>]*aria-label="Eliminar serie 1"/);

    const closedDb = clone();
    closedDb.weeks.w1.sessions[0].session_completion = { status: 'completed', started_at: null, completed_at: '2026-10-22T10:00:00Z' };
    setDb(closedDb);
    setState({ ...getState(), view: 'session', activeWeekId: 'w1', activeSessionId: 's1', activeExerciseId: null, setModal: null, modal: null });
    await ui.renderSession();
    assert.match(app.innerHTML, /data-action="reopenSession"/);

    // Sesión completada: ni la fila ni el modal de serie ofrecen borrar.
    setState({ ...getState(), view: 'exercise', activeExerciseId: 'e1', setModal: null, modal: null });
    await ui.renderExercise();
    assert.doesNotMatch(app.innerHTML, /data-action="deleteSet"/, 'una sesión completada no debe ofrecer borrar series');
    setState({ ...getState(), view: 'exercise', activeExerciseId: 'e1', setModal: { wId: 'w1', sId: 's1', exId: 'e1', setIndex: 0 }, selectedRIR: null, selectedRIRIsOpenEnded: false });
    await ui.renderSetModal();
    assert.doesNotMatch(app.innerHTML, /deleteSetFromModal/, 'sesión completada: el modal de serie es de solo lectura');
});

console.log('UI P3: OK');

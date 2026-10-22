/**
 * ============================================================================
 * STRENGTH TRACKER — SCRIPT DE RENDIMIENTO
 * npm run perf  →  medias de render/save/analytics con un DB de ejemplo
 * ============================================================================
 */

const ITERATIONS = 100;

// --- Mocks mínimos de entorno (Node) ---
const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
    removeItem: (k) => { delete storage[k]; },
    clear: () => { Object.keys(storage).forEach(k => delete storage[k]); },
    get length() { return Object.keys(storage).length; },
    key: (i) => Object.keys(storage)[i] || null
};

const appMock = {
    innerHTML: '',
    classList: { add() {}, remove() {} },
    appendChild() {},
    removeChild() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    focus() {}
};

globalThis.document = {
    body: { className: 'dark', appendChild() {}, removeChild() {} },
    getElementById: () => appMock,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, setAttribute() {}, click() {}, select() {} }),
    addEventListener() {}
};

globalThis.window = {
    matchMedia: () => ({ matches: false }),
    Capacitor: null
};

try {
    Object.defineProperty(globalThis, 'navigator', {
        value: { clipboard: { writeText: async () => {} } },
        configurable: true,
        writable: true
    });
} catch (_e) {
    // navigator puede ser solo-lectura en Node moderno; no hace falta para el benchmark
}

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;

const { utils } = await import(moduleUrl('utils.js'));
const { getDb, setDb, getState } = await import(moduleUrl('data.js'));
const { analytics } = await import(moduleUrl('analytics.js'));
const { ui } = await import(moduleUrl('ui.js'));
const { perf } = await import(moduleUrl('perf.js'));

// --- DB de ejemplo: 30 semanas × 3 sesiones × 6 ejercicios × 4 series ---
const seed = {
    schema_version: 3,
    created_at: new Date().toISOString(),
    modified_at: new Date().toISOString(),
    weeks: {},
    seasons: { s1: { season_id: 's1', name: 'Temporada', start_date: '2026-01-01', end_date: null, objective: 'strength', priority_exercise_keys: [], notes: '', created_at: new Date().toISOString(), modified_at: new Date().toISOString() } }
};

for (let w = 1; w <= 30; w++) {
    const weekId = `w${w}`;
    const sessions = [];
    for (let s = 1; s <= 3; s++) {
        const exercises = [];
        for (let e = 1; e <= 6; e++) {
            const sets = [];
            for (let i = 1; i <= 4; i++) {
                sets.push({
                    set_index: i,
                    reps: 8 + (i % 3),
                    load: 40 + e * 2.5 + (w % 5),
                    rir: i % 4,
                    rir_is_open_ended: false,
                    notes: '',
                    completed_at: `2026-0${(w % 8) + 1}-15T10:00:00.000Z`
                });
            }
            exercises.push({
                exercise_id: `ej${e}-polea`,
                name: `Ejercicio ${e}`,
                equipment_csv_name: 'CABLE TOWER',
                machine_name: `Ejercicio ${e} en polea`,
                pattern: 'traccion_vertical',
                recommendations: '',
                baseline: { set_plan: sets.map(st => ({ set_index: st.set_index, reps: st.reps, load: st.load, unit: 'kg' })) },
                override: null,
                execution: { sets },
                completion: { status: 'completed', completed_at: `2026-0${(w % 8) + 1}-15T10:30:00.000Z` },
                notes: '',
                modified_at: new Date().toISOString()
            });
        }
        sessions.push({
            session_id: `s${s}`,
            title: `Sesión ${s}`,
            goal_summary: 'Fuerza',
            estimated_duration_min: 60,
            session_completion: { status: 'completed', started_at: `2026-0${(w % 8) + 1}-15T10:00:00.000Z`, completed_at: `2026-0${(w % 8) + 1}-15T11:00:00.000Z` },
            scheduled_date: null,
            session_notes: '',
            modified_at: new Date().toISOString(),
            exercises
        });
    }
    seed.weeks[weekId] = {
        week: { week_id: weekId, week_number: w, source: 'LLM', notes: '', modified_at: new Date().toISOString() },
        sessions,
        generated_at: new Date().toISOString(),
        schema_version: 3
    };
}

setDb(utils.load());
// Cargar semilla directamente (más rápido que save en cada iteración)
const db = getDb();
db.weeks = seed.weeks;
db.seasons = seed.seasons;
setDb(db);
utils.save(getDb(), null, true);

const totalExercises = Object.values(seed.weeks).reduce((sum, w) => sum + w.sessions.reduce((s2, ses) => s2 + ses.exercises.length, 0), 0);
console.log('═'.repeat(60));
console.log('Strength Tracker — benchmark de rendimiento');
console.log(`DB: ${Object.keys(seed.weeks).length} semanas · ${totalExercises} ejercicios`);
console.log(`Iteraciones: ${ITERATIONS}`);
console.log('═'.repeat(60));

// 1) save
perf.reset();
const tSave0 = performance.now();
for (let i = 0; i < ITERATIONS; i++) {
    utils.save(getDb(), null, true);
}
const saveWall = performance.now() - tSave0;
const saveStats = perf.stats('save');

// 2) analytics
perf.reset();
const tAn0 = performance.now();
for (let i = 0; i < ITERATIONS; i++) {
    analytics.getObservations(getDb());
}
const anWall = performance.now() - tAn0;
const anStats = perf.stats('analytics.observations');

// 3) render (home + history + analytics alternando)
perf.reset();
const state = getState();
const tR0 = performance.now();
for (let i = 0; i < ITERATIONS; i++) {
    state.view = ['home', 'history', 'analytics'][i % 3];
    await ui.render();
}
const rWall = performance.now() - tR0;
const renderStats = perf.stats('render');

const fmt = (s) => `${String(s.name).padEnd(24)} count=${String(s.count).padStart(4)}  avg=${String(s.avg).padStart(8)}ms  p95=${String(s.p95).padStart(8)}ms  max=${String(s.max).padStart(8)}ms`;

console.log('');
console.log('— Estadísticas por operación —');
console.log(fmt(renderStats));
console.log(fmt(saveStats));
console.log(fmt(anStats));

console.log('');
console.log('— Wall clock (total de la vuelta) —');
console.log(`save:      ${saveWall.toFixed(1)} ms  →  ${(saveWall / ITERATIONS).toFixed(2)} ms/op`);
console.log(`analytics: ${anWall.toFixed(1)} ms  →  ${(anWall / ITERATIONS).toFixed(2)} ms/op`);
console.log(`render:    ${rWall.toFixed(1)} ms  →  ${(rWall / ITERATIONS).toFixed(2)} ms/op`);
console.log(`renderCount total: ${getState().renderCount}`);
console.log('');

const renderAvg = renderStats.avg || (rWall / ITERATIONS);
const saveAvg = saveStats.avg || (saveWall / ITERATIONS);
const ok = renderAvg < 500 && saveAvg < 50;
console.log(ok ? '✓ Dentro de umbrales Fase 0 (render<500ms, save<50ms)' : '⚠ Fuera de umbrales — revisar antes de Fase 1');
console.log('Baseline guardado. Comparar tras Fase 1 con: npm run perf');
process.exit(ok ? 0 : 1);

// Opción D (2026-12-06): las series largas CON RIR deben alimentar las métricas
// de 1RM. Antes, `buildExposuresFrom` limitaba las exposures a confianza 'high'
// (≤8 reps con RIR entero 0-3), así que quien entrena a 9-15 reps veía "—" en
// Historial/Análisis pese a tener tonelaje. Ahora entra toda serie con e1RM
// ajustable por RIR, conservando la etiqueta de confianza para que la UI rotule
// la fiabilidad con honestidad ("alta confianza" vs "estimado · series largas").
//   D.1 Series largas (15 reps) generan exposures, referencia y cambio
//   D.2 getBest1RM/récords/mensual las reflejan y propagan confidence
//   D.3 Sin RIR entero 0-3 (null o abierto 4+) no se fabrica e1RM
//   D.4 Regresión: las series cortas siguen siendo 'high' y no cambian
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = {
    body: { className: 'dark' },
    getElementById: () => ({ innerHTML: '', classList: { add: () => {}, remove: () => {} } }),
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => []
};
globalThis.window = { matchMedia: () => ({ matches: true }), Capacitor: null };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { analytics } = await import(moduleUrl('analytics.js'));
const { setDb } = await import(moduleUrl('data.js'));

const set = (reps, load, rir, open = false) => ({ set_index: 1, reps, load, rir, rir_is_open_ended: open, notes: '' });
const session = (id, date, sets) => ({
    session_id: id,
    scheduled_date: date,
    session_completion: { status: 'completed', completed_at: `${date}T10:00:00Z` },
    exercises: [{ exercise_id: 'hip_ab', name: 'Abducción de cadera', machine_name: 'Máquina A', execution: { sets } }]
});
const makeDb = (sessions) => ({ schema_version: 3, seasons: {}, weeks: { one: { week: { week_number: 1 }, sessions } } });

// Dos sesiones completadas (noviembre y diciembre), ambas 15 reps @RIR 2:
// el patrón real del usuario — series largas que antes quedaban fuera.
const dbLong = makeDb([
    session('a', '2026-11-01', [set(15, 60, 2)]),
    session('b', '2026-12-01', [set(15, 65, 2)])
]);
const key = analytics.getVariants(dbLong)[0].exercise_key;
const bounds = { start: '2026-11-01', end: '2026-12-31' };

// D.1 — Las series largas ya generan exposures: referencia 101.8 kg
// (65×(1+17/30)), primera 94 kg (60×(1+17/30)) y cambio 7.8 kg.
// El tonelaje (todas las series) no se ve afectado.
const m = analytics.summarize(dbLong, key, bounds);
assert.equal(m.exposures.length, 2);
assert.equal(m.first_e1rm, 94);
assert.equal(m.reference_e1rm, 101.8);
assert.equal(m.reference_confidence, 'informational');
assert.equal(m.change, 7.8);
assert.equal(m.best_e1rm, 101.8);
assert.equal(m.best_confidence, 'informational');
assert.equal(m.high_confidence_exposures, 0);
assert.equal(m.tonnage, 15 * 60 + 15 * 65);

// D.2 — Los lectores sobre la BD global también ven los datos y propagan
// la confianza para que la UI rotule ("estimado · series largas").
setDb(dbLong);
assert.equal(analytics.getBest1RM(key), 101.8);
const records = analytics.get1RMRecords(key);
assert.equal(records.length, 2);
assert.equal(records[0].value, 101.8);
assert.equal(records[0].confidence, 'informational');
const monthly = analytics.get1RMMonthlySummary(key);
assert.equal(monthly.length, 2);
assert.equal(monthly[0].value, 101.8);
assert.equal(monthly[0].confidence, 'informational');

// D.3 — Sin RIR entero 0-3 no se fabrica e1RM: con RIR null o abierto
// (4+) la serie sigue excluida de las métricas de 1RM.
const dbNoRir = makeDb([session('a', '2026-11-01', [set(15, 60, null)])]);
assert.equal(analytics.summarize(dbNoRir, key, bounds).exposures.length, 0);
assert.equal(analytics.summarize(dbNoRir, key, bounds).reference_e1rm, null);
assert.equal(analytics.summarize(dbNoRir, key, bounds).reference_confidence, null);
setDb(dbNoRir);
assert.equal(analytics.getBest1RM(key), null);
const dbOpen = makeDb([session('a', '2026-11-01', [set(15, 60, 4, true)])]);
assert.equal(analytics.summarize(dbOpen, key, bounds).exposures.length, 0);

// D.4 — Regresión: series cortas con RIR 0-3 siguen siendo 'high' y sus
// métricas no cambian (106.7 = 80×(1+10/30)).
const dbHigh = makeDb([session('a', '2026-08-01', [set(8, 80, 2)])]);
const keyHigh = analytics.getVariants(dbHigh)[0].exercise_key;
const mHigh = analytics.summarize(dbHigh, keyHigh, { start: '2026-08-01', end: '2026-08-01' });
assert.equal(mHigh.reference_e1rm, 106.7);
assert.equal(mHigh.reference_confidence, 'high');
assert.equal(mHigh.high_confidence_exposures, 1);

console.log('Opción D e1RM: assertions completed');
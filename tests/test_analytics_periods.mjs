import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = { body: { className: 'dark' }, getElementById: () => ({ innerHTML: '', classList: { add: () => {}, remove: () => {} } }) };
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { analytics } = await import(moduleUrl('analytics.js'));

const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const daysAgo = (n) => {
    const date = new Date();
    date.setDate(date.getDate() - n);
    return iso(date);
};
const daysAhead = (n) => daysAgo(-n);

const db = {
    schema_version: 3,
    seasons: {},
    weeks: {
        w1: {
            week: { week_number: 1 },
            sessions: [{
                session_id: 'a',
                scheduled_date: daysAgo(5),
                session_completion: { status: 'completed', completed_at: `${daysAgo(5)}T10:00:00` },
                exercises: [{
                    exercise_id: 'press',
                    name: 'Press',
                    machine_name: 'Máquina A',
                    execution: { sets: [{ reps: 8, load: 80, rir: 2, rir_is_open_ended: false }] }
                }]
            }]
        }
    }
};

// T-04: sin temporada activa el periodo efectivo cae a "último mes".
assert.equal(analytics.effectivePeriod('active_season', {}), 'last_30_days');
assert.equal(analytics.periodBounds('active_season', {}), null, 'periodBounds sigue devolviendo null sin temporada');

const fallbackBounds = analytics.periodBounds(analytics.effectivePeriod('active_season', db.seasons), db.seasons);
const fallbackMetrics = analytics.summarize(db, null, fallbackBounds);
assert.equal(fallbackMetrics.tonnage, 640, 'la instalación limpia debe mostrar datos del último mes');
assert.equal(fallbackMetrics.registered_sets, 1);

// Con temporada activa se respeta la selección.
const activeSeason = { season_id: 's1', name: 'Fuerza', start_date: daysAgo(60), end_date: null };
assert.equal(analytics.effectivePeriod('active_season', { s1: activeSeason }), 'active_season');

// Temporadas cerradas y referencias huérfanas.
const closedSeason = { season_id: 's2', name: 'Volumen', start_date: daysAgo(120), end_date: daysAgo(90) };
assert.equal(analytics.effectivePeriod('season:s2', { s1: activeSeason, s2: closedSeason }), 'season:s2');
assert.equal(analytics.effectivePeriod('season:missing', { s1: activeSeason }), 'all_time');

// Periodos explícitos y estado vacío.
assert.equal(analytics.effectivePeriod('last_30_days', {}), 'last_30_days');
assert.equal(analytics.effectivePeriod('all_time', {}), 'all_time');
assert.equal(analytics.effectivePeriod(undefined, {}), 'all_time');
assert.equal(analytics.effectivePeriod('', {}), 'all_time');

// Una temporada activa creada en el futuro no debe romper el cálculo.
const futureSeason = { season_id: 's3', name: 'Próxima', start_date: daysAhead(10), end_date: null };
const futureBounds = analytics.periodBounds(analytics.effectivePeriod('active_season', { s3: futureSeason }), { s3: futureSeason });
assert.ok(futureBounds && futureBounds.start === daysAhead(10));

console.log('Analítica: periodo efectivo y fallback sin temporada OK');

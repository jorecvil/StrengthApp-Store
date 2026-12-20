import assert from 'node:assert/strict';
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null } });
const { dashboard, previousBounds, chartHtml } = await import('../www/js/progress.js');
const { analytics } = await import('../www/js/analytics.js');
const { adjustSet } = await import('../www/js/setControls.js');

const completed = (date, load, rir) => ({
    session_id: date, scheduled_date: date,
    session_completion: { status: 'completed', completed_at: date + 'T12:00:00' },
    exercises: [{ exercise_id: 'press', name: 'Press', execution: { sets: [{ reps: 6, load, rir }] } }]
});
const today = '2027-01-03';
const db = { weeks: {
    old: { sessions: [completed('2026-12-25', 50, 1), completed('2026-12-28', 55, 1),
        { session_id: 'A', scheduled_date: today, session_completion: { status: 'pending' } }] },
    current: { sessions: [{ session_id: 'A', session_completion: { status: 'in_progress', started_at: today + 'T10:00:00' } },
        { ...completed('2027-01-02', 60, null), scheduled_date: null }] }
} };
const home = dashboard(db, today);
assert.equal(home.next.weekId, 'current');
assert.equal(home.streak, 2);
assert.equal(home.monthly, 1);
assert.equal(home.planned, 2);
assert.equal(home.done, 1);
assert.equal(home.record.load, 55);
assert.equal(dashboard(db, '2026-12-25').record, null);
const bounds = analytics.periodBounds('last_7_days', {}, new Date(2027, 0, 3));
assert.deepEqual(bounds, { start: '2026-12-28', end: today });
assert.deepEqual(previousBounds(bounds), { start: '2026-12-21', end: '2026-12-27' });
const metrics = analytics.summarize(db, null, bounds);
assert.equal(metrics.change, null);
assert.match(chartHtml(metrics, metrics.exposures), /60 kg × 6 reps/);
const noRir = analytics.summarize(db, null, { start: '2027-01-01', end: today });
assert.match(chartHtml(noRir, []), /Carga máxima/);

const fields = { modal_reps: { value: '8' }, modal_load: { value: '1,25' } };
globalThis.document = { getElementById: id => fields[id] };
const group = { querySelector: selector => selector === '.weight-step' ? { value: '2.5' } : undo };
const undo = { closest: () => group };
const tap = dataset => adjustSet({ dataset, closest: () => group });
tap({ weight: 'yes', step: -1 });
assert.equal(fields.modal_load.value, '0');
tap({ action: 'copyPrevious', reps: '12', load: '25' });
assert.equal(fields.modal_reps.value, '12');
adjustSet(undo);
assert.equal(fields.modal_reps.value, '8');
adjustSet(undo);
assert.equal(fields.modal_load.value, '1,25');
assert.ok(undo.disabled);
console.log('Inicio, progreso y ajustes rápidos OK');

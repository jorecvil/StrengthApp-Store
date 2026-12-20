import assert from 'node:assert/strict';

const prefs = new Map();
Object.defineProperty(globalThis, 'localStorage', { value: {
    getItem: key => prefs.get(key) ?? null,
    setItem: (key, value) => prefs.set(key, value),
    removeItem: key => prefs.delete(key)
} });
const { sessionSummary, summaryHtml } = await import('../www/js/sessionSummary.js');
const { saveGoal, readGoal, milestones } = await import('../www/js/milestones.js');
const { utils } = await import('../www/js/utils.js');

const makeSession = (id, sets, machine = 'Banco') => ({
    session_id: id, title: '<Título>', session_notes: 'Nota privada',
    session_completion: { status: 'completed', started_at: '2026-12-01T' + id + ':00:00', completed_at: '2026-12-01T' + id + ':35:00' },
    exercises: [{ name: 'Press', exercise_id: 'press', machine_name: machine, execution: { sets } }]
});
const sessions = [
    makeSession('09', [{ load: 60, reps: 5 }, { load: 40, reps: 10 }]),
    makeSession('10', [{ load: 100, reps: 10 }], 'Otra máquina'),
    makeSession('11', [{ load: 65, reps: 4 }, { load: 40, reps: 11 }, { load: 0, reps: 6 }, { load: 75, reps: null }]),
    makeSession('12', [{ load: 80, reps: 9 }])
];
const db = { weeks: { w: { sessions } } };
const first = sessionSummary(db, 'w', '09');
assert.equal(first.comparison, null);
assert.deepEqual(first.records, []);
const summary = sessionSummary(db, 'w', '11');
assert.equal(summary.duration, '35 min');
assert.equal(summary.volume, 700);
assert.equal(summary.sets, 3);
assert.equal(summary.reps, 21);
assert.equal(summary.comparison.percent, 0);
assert.equal(summary.records.length, 2);
assert.match(summaryHtml(summary), /&lt;Título&gt;/);
assert.doesNotMatch(summaryHtml(summary), /Nota privada/);
sessions[2].session_completion.status = 'in_progress';
assert.equal(sessionSummary(db, 'w', '11'), null);

const goal = { load: 60, reps: 8 };
saveGoal('press', goal);
assert.deepEqual(readGoal('press'), goal);
assert.equal(readGoal('otra'), null);
const history = [{ date: '2026-12-01', load: 60, reps: 6 }, { date: '2026-11-30', load: 48, reps: 10 }];
const result = milestones(history, goal);
assert.equal(result.percent, 80);
assert.deepEqual(result.months.map(m => m.volume), [360, 480]);
assert.equal(milestones([...history, { ...goal, date: '2026-12-02' }], goal).percent, 100);
assert.throws(() => saveGoal('press', { load: 50, reps: 2.5 }));
saveGoal('press', null);
assert.equal(readGoal('press'), null);
assert.equal(utils.hapticsEnabled(), true);
prefs.set('strength_save_vibration', 'off');
assert.equal(utils.hapticsEnabled(), false);
console.log('Resumen, comparación, hitos y preferencias OK');

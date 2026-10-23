// F7: calendario planificado, completado, fuera de plan y vencido.
import assert from 'node:assert/strict';

const { calendar } = await import(new URL('../www/js/calendar.js', import.meta.url).href);

let passed = 0;
const test = (name, fn) => {
    try {
        fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

const at = (day, hour = 10) => new Date(2026, 9, day, hour).toISOString();
const session = (id, scheduled, status = 'pending', completed = null, title = id) => ({
    session_id: id,
    title,
    scheduled_date: scheduled,
    session_completion: { status, started_at: completed, completed_at: completed }
});
const week = (id, number, sessions) => ({ week: { week_id: id, week_number: number }, sessions });
const db = (weeks) => ({ weeks });
const now = new Date(2026, 9, 23, 12);
const day = (month, value) => month.days.find(item => item.date === value);

console.log('--- F7: calendario ---');

test('mes vacío: 31 días, sin sesiones y sin mutar la BD', () => {
    const input = db({});
    const month = calendar.buildMonth(input, 2026, 9, { now });
    assert.equal(month.days.length, 31);
    assert.deepEqual(month.counts, { planned: 0, completed: 0, completedPlanned: 0, completedUnplanned: 0, overdue: 0 });
    assert.equal(day(month, '2026-10-01').isToday, false);
    assert.equal(day(month, '2026-10-23').isToday, true);
    assert.deepEqual(input, db({}));
});

test('sólo planificado: aparece en su fecha y no cuenta como completado', () => {
    const month = calendar.buildMonth(db({ w1: week('w1', 1, [session('s1', '2026-10-24')]) }), 2026, 9, { now });
    const target = day(month, '2026-10-24');
    assert.equal(target.planned.length, 1);
    assert.equal(target.planned[0].session_id, 's1');
    assert.equal(target.completed.length, 0);
    assert.equal(month.counts.planned, 1);
    assert.equal(month.counts.overdue, 0);
});

test('sólo completado sin plan: completado fuera de plan', () => {
    const month = calendar.buildMonth(db({ w1: week('w1', 1, [session('s1', null, 'completed', at(10))]) }), 2026, 9, { now });
    const target = day(month, '2026-10-10');
    assert.equal(target.completed.length, 1);
    assert.equal(target.completedUnplanned.length, 1);
    assert.equal(target.completedPlanned.length, 0);
    assert.equal(month.counts.completedUnplanned, 1);
});

test('completado el mismo día planificado es completado planificado', () => {
    const month = calendar.buildMonth(db({ w1: week('w1', 1, [
        session('planned', '2026-10-10', 'completed', at(10)),
        session('pending', '2026-10-10')
    ]) }), 2026, 9, { now });
    const target = day(month, '2026-10-10');
    assert.equal(target.completedPlanned.length, 1);
    assert.equal(target.completedPlanned[0].session_id, 'planned');
    assert.equal(target.completedUnplanned.length, 0);
    assert.equal(target.planned.length, 1);
    assert.equal(target.planned[0].session_id, 'pending');
    assert.deepEqual(month.counts, { planned: 1, completed: 1, completedPlanned: 1, completedUnplanned: 0, overdue: 1 });
});

test('completado en otra fecha es fuera de plan y no queda vencido', () => {
    const month = calendar.buildMonth(db({ w1: week('w1', 1, [
        session('s1', '2026-10-01', 'completed', at(12))
    ]) }), 2026, 9, { now });
    assert.equal(day(month, '2026-10-01').planned.length, 0);
    assert.equal(day(month, '2026-10-01').overdue.length, 0);
    assert.equal(day(month, '2026-10-12').completedUnplanned.length, 1);
});

test('vencido: planificado anterior a hoy y no completado', () => {
    const month = calendar.buildMonth(db({ w1: week('w1', 1, [
        session('late', '2026-10-01'),
        session('future', '2026-10-30')
    ]) }), 2026, 9, { now });
    assert.equal(day(month, '2026-10-01').overdue.length, 1);
    assert.equal(day(month, '2026-10-30').overdue.length, 0);
    assert.equal(month.counts.overdue, 1);
    assert.equal(month.counts.planned, 2);
});

test('cruza mes y año sin mezclar días de otro mes', () => {
    const data = db({ w1: week('w1', 1, [
        session('dec', '2026-12-31'),
        session('jan', '2027-01-01')
    ]) });
    const december = calendar.buildMonth(data, 2026, 11, { now });
    const january = calendar.buildMonth(data, 2027, 0, { now });
    assert.equal(december.days.length, 31);
    assert.equal(day(december, '2026-12-31').planned.length, 1);
    assert.equal(december.days.some(item => item.date === '2027-01-01'), false);
    assert.equal(day(january, '2027-01-01').planned.length, 1);
});

test('varias semanas con la misma fecha se listan todas', () => {
    const month = calendar.buildMonth(db({
        w1: week('w1', 1, [session('s1', '2026-10-05', 'pending', null, 'Día A')]),
        w2: week('w2', 2, [session('s2', '2026-10-05', 'pending', null, 'Día B')])
    }), 2026, 9, { now });
    const target = day(month, '2026-10-05');
    assert.deepEqual(target.planned.map(item => item.session_id), ['s1', 's2']);
    assert.deepEqual(target.planned.map(item => item.week_id), ['w1', 'w2']);
});

console.log(`Calendario: ${passed}/8 superados`);

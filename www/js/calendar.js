/**
 * ============================================================================
 * STRENGTH TRACKER — CALENDARIO
 * [F7] Vista pura de planificado vs completado. No muta la BD.
 * ============================================================================
 */

import { scheduling } from './scheduling.js';

const pad2 = (value) => String(value).padStart(2, '0');

function normalizeMonth(year, month) {
    const y = Number(year);
    const m = Number(month);
    if (!Number.isFinite(y) || !Number.isFinite(m)) {
        const now = new Date();
        return { year: now.getFullYear(), month: now.getMonth(), today: scheduling.today(now) };
    }
    return { year: Math.trunc(y), month: Math.trunc(m), today: scheduling.today() };
}

function sessionRef(weekId, week, session) {
    return {
        week_id: weekId,
        week_number: week?.week_number || null,
        session_id: session.session_id,
        title: session.title || session.session_id,
        scheduled_date: session.scheduled_date || null,
        status: session.session_completion?.status || 'pending',
        completed_at: session.session_completion?.completed_at || null
    };
}

const byWeekAndSession = (a, b) => (
    (Number(a.week_number) || 0) - (Number(b.week_number) || 0)
    || String(a.title).localeCompare(String(b.title))
);

export const calendar = {
    buildMonth: (db, year, month, options = {}) => {
        const normalized = normalizeMonth(year, month);
        const today = options.now instanceof Date ? scheduling.today(options.now) : normalized.today;
        const totalDays = new Date(normalized.year, normalized.month + 1, 0, 12).getDate();
        const days = [];

        for (let day = 1; day <= totalDays; day += 1) {
            days.push({
                date: `${normalized.year}-${pad2(normalized.month + 1)}-${pad2(day)}`,
                planned: [],
                completed: [],
                completedPlanned: [],
                completedUnplanned: [],
                overdue: [],
                isToday: false
            });
        }

        const dayMap = new Map(days.map(item => [item.date, item]));
        Object.entries(db?.weeks || {}).forEach(([weekId, week]) => {
            (week?.sessions || []).forEach((session) => {
                const ref = sessionRef(weekId, week?.week, session);
                const plannedDay = ref.scheduled_date ? dayMap.get(ref.scheduled_date) : null;
                if (plannedDay && ref.status !== 'completed') {
                    plannedDay.planned.push(ref);
                }
                if (plannedDay && ref.status !== 'completed' && ref.scheduled_date < today) {
                    plannedDay.overdue.push(ref);
                }

                if (ref.status !== 'completed') return;
                const completedDate = scheduling.localDay(ref.completed_at);
                const completedDay = completedDate ? dayMap.get(completedDate) : null;
                if (!completedDay) return;
                completedDay.completed.push(ref);
                if (ref.scheduled_date === completedDay.date) {
                    completedDay.completedPlanned.push(ref);
                } else {
                    completedDay.completedUnplanned.push(ref);
                }
            });
        });

        let planned = 0;
        let completed = 0;
        let completedPlanned = 0;
        let completedUnplanned = 0;
        let overdue = 0;
        days.forEach((day) => {
            day.isToday = day.date === today;
            day.planned.sort(byWeekAndSession);
            day.completed.sort(byWeekAndSession);
            day.completedPlanned.sort(byWeekAndSession);
            day.completedUnplanned.sort(byWeekAndSession);
            day.overdue.sort(byWeekAndSession);
            planned += day.planned.length;
            completed += day.completed.length;
            completedPlanned += day.completedPlanned.length;
            completedUnplanned += day.completedUnplanned.length;
            overdue += day.overdue.length;
        });

        return {
            year: normalized.year,
            month: normalized.month,
            days,
            counts: { planned, completed, completedPlanned, completedUnplanned, overdue }
        };
    }
};

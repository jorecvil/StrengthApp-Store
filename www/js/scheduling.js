/**
 * ============================================================================
 * STRENGTH TRACKER — AGENDA
 * [F6] Asignación determinista de fechas locales, sin UTC y sin dependencias.
 * ============================================================================
 *
 * Reglas:
 * - Sólo se rellenan fechas vacías: las existentes nunca se mueven.
 * - Una sesión completada sin fecha usa el día local de `completed_at`.
 * - Una sesión completada nunca se programa en el futuro.
 * - `scheduled_date` siempre es `YYYY-MM-DD` en calendario local.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const pad2 = (value) => String(value).padStart(2, '0');

const formatDate = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

export const scheduling = {
    today: (now = new Date()) => formatDate(now),

    /** Día local a partir de una fecha `YYYY-MM-DD` o de un instante ISO. */
    localDay: (value) => {
        if (typeof value !== 'string' || !value.trim()) return null;
        const text = value.trim();
        if (DATE_RE.test(text)) return validateDate(text) ? text : null;
        const parsed = new Date(text);
        return Number.isNaN(parsed.getTime()) ? null : formatDate(parsed);
    },

    /** Suma días en calendario local, sin convertir a UTC. */
    addDays: (date, days) => {
        if (!validateDate(date)) return null;
        const [year, month, day] = date.split('-').map(Number);
        // Mediodía local evita saltos de día en cambios de horario.
        return formatDate(new Date(year, month - 1, day + Number(days || 0), 12));
    },

    defaultCadence: (sessions = []) => (sessions.length >= 5 ? 1 : 2),

    scheduleSessions: (sessions, options = {}) => {
        const list = Array.isArray(sessions) ? sessions : [];
        const today = scheduling.today(options.now instanceof Date ? options.now : new Date());
        const requestedStart = options.startDate;
        const startDate = validateDate(requestedStart) ? requestedStart : today;
        const requestedCadence = Number(options.cadenceDays);
        const cadenceDays = Number.isFinite(requestedCadence)
            ? Math.min(7, Math.max(1, Math.round(requestedCadence)))
            : scheduling.defaultCadence(list);

        let slot = 0;
        return list.map((session) => {
            const copy = { ...session };
            const existing = validateDate(copy.scheduled_date) ? copy.scheduled_date : null;
            if (existing) {
                copy.scheduled_date = existing;
                return copy;
            }

            const status = copy.session_completion?.status;
            if (status === 'completed') {
                const completed = scheduling.localDay(copy.session_completion?.completed_at);
                const completedDay = completed && completed > today ? today : completed;
                copy.scheduled_date = completedDay || today;
                return copy;
            }

            copy.scheduled_date = scheduling.addDays(startDate, slot * cadenceDays);
            slot += 1;
            return copy;
        });
    },

    /** Filas para el preview; no modifica las sesiones originales. */
    preview: (sessions, options = {}) => {
        const list = Array.isArray(sessions) ? sessions : [];
        const scheduled = scheduling.scheduleSessions(list, options);
        const rows = scheduled.map((session, index) => ({
            title: session.title || session.session_id || `Día ${index + 1}`,
            date: session.scheduled_date,
            preserved: Boolean(validateDate(list[index]?.scheduled_date)),
            completed: session.session_completion?.status === 'completed'
        }));
        return {
            sessions: scheduled,
            rows,
            preservedCount: rows.filter(row => row.preserved).length,
            assignedCount: rows.filter(row => !row.preserved).length
        };
    }
};

function validateDate(value) {
    if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day, 12);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

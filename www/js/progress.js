import { analytics } from './analytics.js';
import { scheduling } from './scheduling.js';
import { utils } from './utils.js';

export function dashboard(db, today = scheduling.today()) {
    const monday = analytics.isoWeek(today);
    const sunday = scheduling.addDays(monday, 6);
    let planned = 0, done = 0, monthly = 0, streak = 0;
    let active = null, pending = null, record = null;
    const weeks = new Set();
    for (const [weekId, week] of Object.entries(db?.weeks || {})) {
        for (const session of week.sessions || []) {
            const { status, started_at, completed_at } = session.session_completion || {};
            const date = session.scheduled_date;
            if (date >= monday && date <= sunday) {
                planned++;
                if (status === 'completed') done++;
            }
            if (status === 'completed') {
                const day = scheduling.localDay(completed_at);
                if (!day || day > today) continue;
                weeks.add(analytics.isoWeek(day));
                if (day.slice(0, 7) === today.slice(0, 7)) monthly++;
            } else if (status === 'in_progress') {
                const time = Date.parse(started_at) || 0;
                if (!active || time > active.time) active = { weekId, session, time };
            } else if (date === today && !pending) pending = { weekId, session };
        }
    }
    // La semana actual aún puede completarse.
    let cursor = weeks.has(monday) ? monday : scheduling.addDays(monday, -7);
    while (weeks.has(cursor)) {
        streak++;
        cursor = scheduling.addDays(cursor, -7);
    }
    const best = new Map();
    for (const item of analytics.exposures(db, null, { start: null, end: today })) {
        const previous = best.get(item.exercise_key);
        if (previous !== undefined && item.adjusted_e1rm <= previous) continue;
        if (previous !== undefined) record = item;
        best.set(item.exercise_key, item.adjusted_e1rm);
    }
    return { planned, done, monthly, streak, record, next: active || pending };
}

export function dashboardHtml(db) {
    const { planned, done, monthly, streak, record, next } = dashboard(db);
    const resume = next?.session.session_completion?.status === 'in_progress';
    const hasPlans = Object.keys(db?.weeks || {}).length > 0;
    return `<section class="training-today home-training">
        <div class="home-training-title">
        <small>${resume ? 'EN CURSO' : 'HOY'}</small>
        <h2>${next ? utils.esc(next.session.title || next.session.session_id) : hasPlans ? 'Sin sesión programada' : 'Tu primera semana'}</h2>
        </div>
        ${next ? `<button data-action="trainToday" data-week-id="${utils.esc(next.weekId)}" data-session-id="${utils.esc(next.session.session_id)}">${resume ? 'Continuar' : 'Ver'} entrenamiento →</button>` :
        `<button data-action="${hasPlans ? 'openPlanes' : 'createManualWeek'}">${hasPlans ? 'Elegir sesión' : 'Crear semana'} →</button>`}
        <div class="flex justify-between home-week"><span>Plan semanal</span><strong>${planned ? done + ' de ' + planned : 'Sin programar'}</strong></div>
        ${planned ? `<progress aria-label="Sesiones programadas completadas" max="${planned}" value="${done}"></progress>` : ''}
        <div class="today-stats"><span>Sesiones este mes <b>${monthly}</b></span><span>Racha semanal <b>${streak}</b></span></div>
        ${record ? `<small>Último récord estimado · ${utils.esc(record.display_name)} · ${record.adjusted_e1rm} kg · ${record.date}</small>` : ''}
    </section>`;
}

export function previousBounds({ start, end }) {
    if (!start || !end || start > end) return null;
    const days = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
    return { start: scheduling.addDays(start, -days), end: scheduling.addDays(start, -1) };
}

export function progressNav(active) {
    return `<nav class="progress-tabs" aria-label="Mi progreso">
        <button data-action="openAnalytics" aria-current="${active === 'analytics' ? 'page' : 'false'}">Análisis</button>
        <button data-action="openHistory" aria-current="${active === 'history' ? 'page' : 'false'}">Historial</button>
    </nav>`;
}

export function chartHtml(metrics, performance) {
    const loads = new Map();
    for (const item of metrics.observations) {
        const previous = loads.get(item.session_key);
        if (!previous || item.load > previous.load || (item.load === previous.load && item.reps > previous.reps)) {
            loads.set(item.session_key, item);
        }
    }
    const chart = (items, estimated) => {
        if (!items.length) return '<p>Sin series con carga en este periodo.</p>';
        const values = items.map(item => estimated ? item.adjusted_e1rm : item.load);
        const low = Math.min(...values), high = Math.max(...values);
        const y = value => high === low ? 52 : 88 - (value - low) / (high - low) * 72;
        const x = i => items.length === 1 ? 150 : 12 + i * 276 / (items.length - 1);
        const line = data => data.map((v, i) => x(i) + ',' + y(v)).join(' ');
        return `<div class="session-chart">
            <div class="flex justify-between text-small"><b>${estimated ? 'Fuerza estimada' : 'Carga máxima'}</b><span>${low === high ? low : low + ' – ' + high} kg</span></div>
            <svg class="analytics-chart" viewBox="0 0 300 102" role="img" aria-label="Evolución por sesión en kg">
                <path d="M12 16H288 M12 52H288 M12 88H288" stroke="currentColor" opacity=".14"/>
                <polyline fill="none" stroke="var(--accent)" stroke-width="3" points="${line(values)}"/>
                ${estimated && items.length > 2 ? `<polyline fill="none" stroke="var(--text-muted)" stroke-width="2" stroke-dasharray="4" points="${line(items.map(item => item.trend))}"/>` : ''}
                ${values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="var(--accent)"/>`).join('')}
                <circle class="chart-pointer" cx="${x(items.length - 1)}" cy="${y(values.at(-1))}" r="6" fill="none" stroke="currentColor" stroke-width="2"/>
            </svg>
            ${items.length > 1 ? `<div class="flex justify-between text-small text-muted"><span>${items[0].date}</span><span>${items.at(-1).date}</span></div>
            <input type="range" min="0" max="${items.length - 1}" value="${items.length - 1}" aria-label="Explorar sesiones" class="chart-slider">` : ''}
            <output>${items.map((item, i) => `<span ${i === items.length - 1 ? '' : 'hidden'}>${item.date} · ${item.load} kg × ${item.reps} reps${estimated ? ' · e1RM ' + values[i] + ' kg' : ''}</span>`).join('')}</output>
        </div>`;
    };
    const loadChart = chart([...loads.values()], false);
    return performance.length ? chart(performance, true) +
        '<p class="text-small text-muted">Mejor estimación por sesión. La línea discontinua muestra la media móvil de tres sesiones.</p><details><summary>Ver cargas con y sin RIR</summary>' + loadChart + '</details>' :
        loadChart + '<p class="text-small text-muted">Para estimar la fuerza, registra un RIR de 0 a 3 y termina la sesión.</p>';
}

import { getDb, setDb } from './data.js';
import { draftCatalog } from './library.js';
import { utils } from './utils.js';

const valid = goal => Number.isFinite(goal?.load) && goal.load > 0 && goal.load <= 2000 &&
    Number.isInteger(goal.reps) && goal.reps > 0 && goal.reps <= 200;

function goalKey(key) {
    const lib = getDb().catalogs?.library;
    return Object.keys(lib?.links || {}).find(k => lib.links[k] === key && lib.goals?.[k]) || key;
}

export function readGoal(key) {
    const goal = getDb().catalogs?.library?.goals?.[goalKey(key)];
    return valid(goal) ? goal : null;
}

export function saveGoal(key, goal) {
    if (!key || (goal !== null && !valid(goal))) throw new Error('Revisa la carga y las repeticiones.');
    const db = getDb(), catalogs = draftCatalog(db.catalogs);
    const id = goalKey(key);
    if (goal === null) delete catalogs.library.goals[id];
    else catalogs.library.goals[id] = {load:goal.load,reps:goal.reps};
    const next = {...db,catalogs};
    if (!utils.flushSave() || !utils.save(next,null,true)) throw new Error('No se pudo guardar la meta.');
    setDb(next);
}

export function milestones(history, goal) {
    let best = null, progress = 0;
    const monthly = new Map();
    for (const item of history) {
        if (!best || item.load > best.load || (item.load === best.load && item.reps > best.reps)) best = item;
        if (goal) {
            // Ambos umbrales deben alcanzarse en una misma serie.
            const ratio = Math.min(1, item.load / goal.load, item.reps / goal.reps);
            progress = Math.max(progress, ratio);
        }
        const key = item.date.slice(0, 7);
        const month = monthly.get(key) || { key, volume: 0, sets: 0, peak: 0 };
        month.volume += item.load * item.reps;
        month.sets++;
        month.peak = Math.max(month.peak, item.load);
        monthly.set(key, month);
    }
    const percent = progress >= 1 ? 100 : Math.min(99, Math.floor(progress * 100 + 1e-8));
    return { best, percent, months: [...monthly.values()].sort((a, b) => b.key.localeCompare(a.key)).slice(0, 6) };
}

export function goalHtml(key, history) {
    if (!key || !history.length) return '';
    const goal = readGoal(key);
    const { best, percent, months } = milestones(history, goal);
    const attr = `data-ex-key="${utils.esc(key)}"`;
    const peak = Math.max(...months.map(m => m.volume));
    return `<section class="card goals">
        <div class="flex justify-between align-center"><h3>Mi objetivo</h3>
            <button class="secondary small" data-action="editGoal" ${attr}>${goal ? 'Editar' : 'Crear meta'}</button></div>
        ${goal ? `<p><strong>${goal.load} kg × ${goal.reps} reps</strong> · ${percent === 100 ? '¡Conseguido!' : percent + ' %'}</p>
            <progress aria-label="Progreso de la meta" value="${percent}" max="100"></progress>
            <small>Cuenta la serie que más se acerca a ambas metas a la vez.</small>
            <button class="ghost small" data-action="clearGoal" ${attr}>Quitar meta</button>` : ''}
        <p>Mayor carga · <b>${best.load} kg × ${best.reps} reps</b></p>
        <small class="text-muted">Historial completo de esta variante. La meta se incluye en tus copias de seguridad.</small>
        <details><summary>Últimos meses con actividad</summary>
            ${months.map(m => `<div class="month-row"><b>${new Date(m.key + '-01T12:00:00').toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}</b> · ${m.sets} series · máximo ${m.peak} kg
                <progress aria-label="Volumen mensual" value="${m.volume}" max="${peak}"></progress>${Math.round(m.volume * 100) / 100} kg de volumen</div>`).join('')}
        </details>
    </section>`;
}

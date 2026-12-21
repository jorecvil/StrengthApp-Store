import { utils } from './utils.js';
import { logic } from './logic.js';
import { isUnassignedMachine } from './exerciseCatalog.js';

const esc=utils.esc;
const date=s=>s.scheduled_date ? utils.formatDate(s.scheduled_date+'T12:00:00') : 'Sin fecha';
const arrow='<span class="day-arrow" aria-hidden="true">›</span>';
const attrs=(week,s)=>`data-week-id="${esc(week)}" data-session-id="${esc(s.session_id)}"`;
const back=s=>`<button class="ghost small" data-action="openSession" data-session-id="${esc(s.session_id)}">← Día</button>`;

export function weekCard(week,s,label) {
    const status=s.session_completion.status;
    const title=esc(s.title || 'Entreno');
    return `<article class="card week-day ${status==='in_progress'?'active':''}">
        <div class="week-day-title">
            <h3>${title}</h3>
            <span class="badge ${esc(status)}">${esc(label)}</span>
        </div>
        <p class="text-small text-muted">${date(s)} · ${s.exercises.length} ${s.exercises.length===1?'ejercicio':'ejercicios'}${s.estimated_duration_min?' · '+esc(s.estimated_duration_min)+' min':''}</p>
        ${s.goal_summary?`<p class="week-goal text-small">${esc(s.goal_summary)}</p>`:''}
        <button class="week-open" data-action="openSession" data-session-id="${esc(s.session_id)}" aria-label="Abrir día ${title}">${arrow}</button>
        <div class="week-day-actions">
            <button type="button" class="secondary small" data-action="editSession" data-session-id="${esc(s.session_id)}">Editar día</button>
            <button type="button" class="ghost small" data-action="exportSession" ${attrs(week,s)} aria-label="Exportar día en JSON">JSON</button>
        </div>
    </article>`;
}

function stats(s) {
    const rows=s.exercises.map(ex=>{
        const sets=ex.execution.sets;
        return {ex,logged:sets.filter(x=>x.reps>0).length,
            total:Math.max(logic.getResolvedPlan(ex).length,sets.length),
            done:ex.completion.status==='completed'};
    });
    return {rows,logged:rows.reduce((n,r)=>n+r.logged,0),total:rows.reduce((n,r)=>n+r.total,0)};
}

export function dayDetails(week,s) {
    const locked=s.session_completion.status==='completed';
    const {total}=stats(s);
    return `<header>${back(s)}<h3>Detalles del día</h3></header>
    <main class="container day-details">
        <p class="text-muted text-small">${date(s)}</p>
        <h2>${esc(s.title || 'Sesión')}</h2>
        <dl>
            <div><dt>Duración prevista</dt><dd>${s.estimated_duration_min?esc(s.estimated_duration_min)+' min':'—'}</dd></div>
            <div><dt>Ejercicios</dt><dd>${s.exercises.length}</dd></div>
            <div><dt>Series</dt><dd>${total}</dd></div>
        </dl>
        <section class="card"><h3>Objetivo</h3><p class="note-text">${esc(s.goal_summary || 'Sin objetivo indicado')}</p></section>
        <section class="card">
            ${locked?`<h3>Notas de la sesión</h3><p class="note-text">${esc(s.session_notes || 'Sin notas')}</p>`:`
            <label for="session_notes_input">Notas de la sesión</label>
            <textarea id="session_notes_input" maxlength="2000" rows="4" placeholder="Cómo te sentiste…"
                data-change-action="updateSessionNote" ${attrs(week,s)}>${esc(s.session_notes || '')}</textarea>
            <button class="primary w-full" data-action="saveDayNotes">Guardar y volver</button>`}
        </section>
        <button class="secondary w-full" data-action="exportSession" ${attrs(week,s)}>Exportar día</button>
    </main>`;
}

export function dayList(week,s,activeId,elapsed) {
    const {rows,logged,total}=stats(s);
    const c=s.session_completion;
    const locked=c.status==='completed', pending=c.status==='pending';
    const current=c.status==='in_progress' && (rows.find(r=>!r.done && r.ex.exercise_id===activeId)
        || rows.find(r=>!r.done && r.logged>0) || rows.find(r=>!r.done));
    const time=c.status==='in_progress' && c.started_at ? `<span id="session_chrono" aria-label="Tiempo transcurrido">${elapsed(c.started_at)}</span>`
        : pending && s.estimated_duration_min ? esc(s.estimated_duration_min)+' min' : '';
    return `<header class="day-head">
        <button class="ghost small" data-action="openWeek" data-week-id="${esc(week)}">← Semana</button>
        <h3>${esc(s.title || 'Sesión')}</h3>
    </header>
    <main class="container day-list">
        <div class="day-progress">
            <span>${date(s)}${time?' · '+time:''}</span>
            <strong>${logged} de ${total} series</strong>
        </div>
        ${total?`<progress aria-label="Series registradas" max="${total}" value="${logged}"></progress>`:''}
        <div class="day-rows">
        ${rows.map((row,i)=>{
            const {ex,done}=row;
            const active=current===row;
            const machine=isUnassignedMachine(ex)?'Máquina sin asignar':ex.equipment_csv_name || ex.machine_name || 'General';
            return `<button type="button" class="day-row${active?' day-current':''}" data-action="openExercise" data-exercise-id="${esc(ex.exercise_id)}" ${active?'aria-current="step"':''}>
                <span class="day-index" aria-hidden="true">${done?'✓':active?'▶':i+1}</span>
                <span class="day-name">
                    <strong>${esc(ex.name)}</strong>
                    <small>${esc(machine)}${ex.superset?' · Superserie '+esc(ex.superset):''}${ex.target_1rm?' · 1RM '+esc(ex.target_1rm.value)+' kg':''}</small>
                </span>
                <span class="day-count" aria-label="${done?'Completado, ':''}${row.logged} de ${row.total} series">${row.logged}/${row.total}</span>
                ${arrow}
            </button>`;
        }).join('') || '<p class="card">Sin ejercicios todavía</p>'}
        </div>
        ${locked?'':`<details class="day-add" ${rows.length?'':'open'}><summary>＋ Añadir ejercicio</summary>
            <button class="secondary w-full mb-s" data-action="sessionLibrary">Añadir desde Biblioteca</button>
            <button class="secondary w-full" data-action="addNewExerciseToSession" ${attrs(week,s)}>Añadir ejercicio extra</button>
        </details>`}
        <div class="day-actions">
            <button type="button" class="secondary" data-action="dayDetails"><span aria-hidden="true">ⓘ</span> Detalles del día</button>
            ${locked?'<button class="primary" data-action="viewReport">Ver resumen</button>':
                pending?'<button class="primary" data-action="startSession">Iniciar sesión</button>':
                '<button class="primary" data-action="finishSession"><span aria-hidden="true">✓</span> Finalizar sesión</button>'}
        </div>
        ${locked?'<button type="button" class="ghost w-full" data-action="reopenSession">↩ Reabrir sesión</button>':''}
    </main>`;
}

import { utils } from './utils.js';
import { logic } from './logic.js';
import { compactCatalog } from './library.js';
import { buildVariantKeyForExercise, resolveMachine } from './exerciseCatalog.js';

export function weekResult(db, weekId, {notes=false, catalog=false, gym=''} = {}) {
    const week = db.weeks[weekId];
    const totals = { sessions: week.sessions.length, completed:0, partial:0, pending:0, planned:0, logged:0, extra:0, missing:0, reps:0, volume_kg:0 };
    const sessions = week.sessions.map(session=>{
        let started=false;
        const exercises = session.exercises.map(ex=>{
            const plan=logic.getResolvedPlan({...ex,override:null});
            const effective=logic.getResolvedPlan(ex);
            const actuals=ex.execution?.sets || [];
            const slots=Array.from({ length: Math.max(plan.length,effective.length) },(_,i)=>({
                set_index:i+1,planned:plan[i] || null,adjusted:ex.override ? effective[i] || null : undefined,actual:null
            }));
            totals.planned+=plan.length;
            let position=0;
            for (const set of actuals) {
                const index=set.is_extra ? -1 : (set.plan_index ?? position++);
                if (set.plan_index !== undefined && !set.is_extra) position=Math.max(position,index+1);
                if (!(set.reps>0)) continue;
                started=true;
                let slot=slots[index];
                if (!slot || slot.actual) {
                    slot={set_index:slots.length+1,planned:null};
                    slots.push(slot);
                }
                if (!slot.planned) totals.extra++;
                totals.logged++;
                totals.reps+=Number(set.reps);
                totals.volume_kg+=set.reps*(set.load || 0);
                slot.actual={reps:set.reps,load:set.load ?? null,unit:'kg',rir:set.rir ?? null,rir_is_open_ended:!!set.rir_is_open_ended};
                if (notes && set.notes) slot.actual.notes=set.notes;
            }
            for (const slot of slots) {
                if (slot.planned && !slot.actual) totals.missing++;
                const target=ex.override ? slot.adjusted : slot.planned;
                if (target && slot.actual && (!ex.original_variant || ex.original_variant===buildVariantKeyForExercise(ex,db.catalogs))) {
                    slot.delta_reps=slot.actual.reps-target.reps;
                    if (target.load !== null && slot.actual.load !== null && target.unit === 'kg') slot.delta_kg=Number((slot.actual.load-target.load).toFixed(3));
                }
                for (const item of [slot.planned,slot.adjusted]) if (item) item.set_index=slot.set_index;
            }
            return {exercise_id:buildVariantKeyForExercise(ex,db.catalogs),instance_id:ex.exercise_id,canonical_exercise_id:ex.canonical_exercise_id,
                name:ex.name,machine_id:resolveMachine(ex,db.catalogs).key,planned_variant:ex.original_variant,pattern:ex.pattern,progression:ex.progression,
                sets:slots,...(notes ? {notes:ex.notes,recommendations:ex.recommendations} : {})};
        });
        const status=session.session_completion?.status==='completed' ? 'completed' : started || session.session_completion?.status==='in_progress' ? 'partial':'pending';
        totals[status]++;
        return {session_id:session.session_id,title:session.title,status,scheduled_date:session.scheduled_date,exercises,...(notes?{notes:session.session_notes}:{})};
    });
    totals.volume_kg=Number(totals.volume_kg.toFixed(3));
    return {payload_type:'week_result',schema_version:'1.0',week_ref:{week_id:weekId,week_number:week.week.week_number,...(notes?{notes:week.week.notes}:{})},
        totals,sessions,...(catalog ? {catalog:compactCatalog(db,gym)} : {})};
}

export function renderWeekResult(ui,db,id) {
    const esc=utils.esc;
    const result=weekResult(db,id);
    const t=result.totals;
    const format = s=>s ? (s.load===null?'Carga sin registrar':s.load+' kg')+' × '+s.reps+(s.rir!==undefined && s.rir!==null?' · RIR '+s.rir+(s.rir_is_open_ended?'+':''):'') : '—';
    ui.app.innerHTML=`<header><button class="ghost" data-action="openWeek" data-week-id="${esc(id)}">← Semana</button><h3>Resultados</h3></header>
    <main class="container library"><section class="training-today"><small>SEMANA ${esc(result.week_ref.week_number)}</small>
        <h2>${t.completed} de ${t.sessions} sesiones completadas</h2>
        <p>${t.partial} ${t.partial===1?'parcial':'parciales'} · ${t.pending} ${t.pending===1?'pendiente':'pendientes'}</p>
        <p>${t.logged} series registradas · ${t.reps} repeticiones · ${t.volume_kg} kg</p>
        <small>${t.planned} ${t.planned===1?'prevista':'previstas'} · ${t.missing} sin registrar · ${t.extra} adicionales</small></section>
    ${result.sessions.map(s=>`<details class="card"><summary>${esc(s.title)} · ${({completed:'Completada',partial:'Parcial',pending:'Pendiente'})[s.status]}</summary>
        ${s.exercises.map(ex=>`<h3>${esc(ex.name)}</h3><small>${esc(ex.machine_id)} ${ex.planned_variant ? ' · Prevista: '+esc(ex.planned_variant):''}</small>
        ${ex.sets.map(row=>`<p><b>${row.set_index}.</b> Plan ${esc(format(row.planned))}${row.adjusted ? ' · Ajuste '+esc(format(row.adjusted)):''}<br>${row.actual ? 'Realizado '+esc(format(row.actual)) : 'Sin registrar'}</p>`).join('')}`).join('')}</details>`).join('')}
    <section class="card"><h2>Preparar la siguiente semana</h2>
        <label class="lib-check"><input type="checkbox" name="notes">Incluir notas y recomendaciones</label>
        <label>Catálogo para ChatGPT<select name="gym"><option value="">Sin catálogo</option><option value="all">Todo el material activo</option>${Object.values(db.catalogs?.library?.gyms || {}).map(g=>`<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}</select></label>
        <details><summary>Vista previa del JSON</summary><textarea rows="9" readonly aria-label="Informe semanal"></textarea></details>
        <div class="lib-line"><button class="primary" data-week-file>Guardar JSON</button><button class="secondary" data-week-copy>Copiar</button></div>
        <p class="text-small">Comparte el informe con ChatGPT y pide el siguiente plan en formato week. Mantén los identificadores y respeta las instrucciones de progresión.</p>
    </section></main>`;
    const root=ui.app.querySelector('main');
    let payload;
    const refresh=()=>{
        const gym=root.querySelector('[name="gym"]').value;
        payload=weekResult(db,id,{notes:root.querySelector('[name="notes"]').checked,catalog:!!gym,gym:gym==='all'?'':gym});
        root.querySelector('textarea').value=JSON.stringify(payload,null,2);
    };
    refresh();
    root.addEventListener('change',refresh);
    root.querySelector('[data-week-file]').addEventListener('click',()=>utils.download(payload,'resultados-semana-'+result.week_ref.week_number+'.json'));
    root.querySelector('[data-week-copy]').addEventListener('click',async ()=>{
        try { await navigator.clipboard.writeText(JSON.stringify(payload)); ui.toast('Informe copiado'); }
        catch { ui.toast('Copia el texto de la vista previa.'); }
    });
}

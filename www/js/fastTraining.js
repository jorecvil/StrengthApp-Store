import { utils } from './utils.js';
import { logic } from './logic.js';
import { backup } from './backup.js';
import { restTimer } from './restTimer.js';
import { restSeconds } from './gymMode.js';
import { resolveMachine } from './exerciseCatalog.js';

export function setupText(m) {
    return [m.stepKg && 'Paso '+m.stepKg+' kg',m.seat && 'Asiento '+m.seat,m.backrest && 'Respaldo '+m.backrest,m.grip && 'Agarre '+m.grip].filter(Boolean).join(' · ');
}

export function quickHtml(db,session,ex,plan,compact=false) {
    const machine=resolveMachine(ex,db.catalogs);
    const m=db.catalogs?.library?.prefs?.['machines:'+machine.key] || {};
    const sets=ex.execution.sets;
    const i=plan.findIndex((p,j)=>!sets[j]?.reps && !sets[j]?.is_extra);
    const next=plan[i];
    const canRegister=session.session_completion?.status!=='completed' && next && Number.isFinite(next.load) && next.reps>0 && !ex.original_variant && (sets[i]?.load ?? null)===null;
    const last=sets.at(-1);
    const mates=session.exercises.filter(x=>x!==ex && ex.superset && x.superset===ex.superset);
    const choices=['','A','B','C','D'];
    const esc=utils.esc;
    return `<section class="card library quick15">
        ${compact ? '' : `<b>${esc(m.name || machine.name)}</b> · <span id="session_chrono">${session.session_completion.started_at?'…':'Sin iniciar'}</span>`}
        ${setupText(m)?'<p>'+esc(setupText(m))+'</p>':''}
        ${!compact && canRegister ? `<button class="primary w-full" data-fast15="${i}">Registrar serie ${i+1} · ${next.load} kg × ${next.reps}</button><small>Guarda el objetivo sin RIR. Pulsa ✔ para editar.</small>`:''}
        ${mates.map(x=>`<button class="secondary w-full" data-action="openExercise" data-exercise-id="${esc(x.exercise_id)}">Superserie ${esc(ex.superset)} → ${esc(x.name)}</button>`).join('')}
        <details><summary>${compact?'Superseries y descendentes':'Vista y técnicas de entrenamiento'}</summary>
        ${compact?'':`
        <label class="lib-check"><input type="checkbox" data-simple15 ${localStorage.getItem('simple15')==='1'?'checked':''}>Vista sencilla</label>`}
        <label>Superserie · asigna la misma letra a los ejercicios<select data-pair15>${choices.map(v=>`<option value="${v}" ${v===ex.superset?'selected':''}>${v || 'Sin grupo'}</option>`).join('')}</select></label>
        ${last?.reps>0 && last.load>0 && sets.length>=plan.length && sets.length<50 && !last.variant?`<label>Serie descendente · peso en kg<input data-drop15 type="number" min="0" max="${last.load}" step="any" value="${Math.max(0,last.load-(Number(m.stepKg)||2.5))}"></label>
        <button class="secondary" data-drop-add>Añadir serie descendente</button>`:'<small>Al registrar la última serie con peso podrás añadir una descendente.</small>'}
        </details></section>`;
}
export function bindQuick(ui,db,session,ex,plan,wId) {
    const panel=ui.app.querySelector?.('.quick15');
    if (!panel?.querySelector) return;
    const simple=panel.querySelector('[data-simple15]');
    if (simple) {
        const toggle=()=>panel.parentElement.classList.toggle('simple15',simple.checked);
        toggle();
        simple.addEventListener('change',()=>{localStorage.setItem('simple15',simple.checked?'1':'0');toggle();});
    }
    const save=async()=>{
        ex.modified_at=session.modified_at=utils.isoNow();
        utils.save(db,backup.auto);
        ui._lastRenderKey=null;
        await ui.render();
    };
    panel.querySelector('[data-pair15]').addEventListener('change',async e=>{
        if (session.session_completion.status==='completed') return;
        ex.superset=e.target.value;
        await save();
    });
    panel.querySelector('[data-drop-add]')?.addEventListener('click',async()=>{
        const load=utils.parseDecimal(panel.querySelector('[data-drop15]').value);
        const sets=ex.execution.sets;
        if (session.session_completion.status==='completed' || sets.length>=50) return;
        if (load===null || load<0 || load>=sets.at(-1).load) return ui.toast('Elige un peso inferior al anterior');
        sets.push({set_index:sets.length,load,reps:null,rir:null,is_extra:true,drop:true,notes:''});
        await save();
    });
    panel.querySelector('[data-fast15]')?.addEventListener('click',async e=>{
        const i=Number(e.currentTarget.dataset.fast15);
        if (ex.execution.sets[i]?.reps || session.session_completion.status==='completed') return;
        const repsField=document.getElementById('reps_'+i);
        const loadField=document.getElementById('load_'+i);
        if (utils.parseDecimal(repsField?.value)!==plan[i].reps || utils.parseDecimal(loadField?.value)!==plan[i].load) return ui.toast('Confirma los ajustes de la serie con el círculo');
        e.currentTarget.disabled=true;
        const {reps,load}=plan[i];
        if (!await logic.updateSet(wId,session.session_id,ex.exercise_id,i,{reps,load,rir:null})) return;
        const seconds=restSeconds(ex);
        if (seconds) restTimer.start(seconds);
        ui._lastRenderKey=null;
        await ui.render();
        ui.toast('Serie registrada');
    });
}

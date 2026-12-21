import { utils } from './utils.js';
import { logic } from './logic.js';
import { resolveMachine } from './exerciseCatalog.js';
import { difference } from './seriesComparison.js';
import { restTimer } from './restTimer.js';
import { restSeconds } from './gymMode.js';

const esc=utils.esc;
const number=n=>Number.isFinite(n) ? String(n).replace('.',',') : '—';
const pair=s=>s ? number(s.load)+' × '+number(s.reps) : '—';
const rirText=s=>Number.isInteger(s?.rir) ? ' · RIR '+s.rir+(s.rir_is_open_ended?'+':'') : '';

export function compactExercise(db,session,ex,plan,refs,wId) {
    const sets=ex.execution.sets;
    const count=Math.max(sets.length,plan.length);
    const index=Array.from({length:count},(_,i)=>i).find(i=>!(sets[i]?.reps>0));
    const machine=resolveMachine(ex,db.catalogs);
    const name=machine.key==='sin_asignar' ? 'Máquina sin asignar' :
        db.catalogs?.library?.prefs?.['machines:'+machine.key]?.name || machine.name;
    const target=i=>sets[i]?.is_extra ? null : plan[sets[i]?.plan_index ?? i];
    const attrs=`data-week-id="${esc(wId)}" data-session-id="${esc(session.session_id)}" data-exercise-id="${esc(ex.exercise_id)}"`;
    const rows=Array.from({length:count},(_,i)=>{
        const set=sets[i], done=set?.reps>0, active=i===index;
        const today=done ? pair(set) : active ? 'Actual' : '—';
        const expected=set?.drop?'Desc.':set?.is_extra?'Extra':pair(target(i));
        const source=refs[i]?.origin;
        const hint=[set?.equipment_name,source,done && difference(refs[i],set)].filter(Boolean).map(esc).join(' · ');
        return `<button type="button" class="compact-row ${active?'current':''}" data-action="openSetModal" ${attrs} data-set-idx="${i}"
            aria-label="${done?'Editar':'Completar'} serie ${i+1}, plan ${expected}, anterior ${pair(refs[i])}, hoy ${today}${rirText(set)}" ${active?'aria-current="step"':''}>
            <span>${i+1}${done?'✓':''}</span><span>${expected}</span><span>${pair(refs[i])}</span><strong>${today}</strong>
            ${hint ? `<small>${hint}</small>` : ''}
        </button>`;
    }).join('');
    const set=sets[index], goal=target(index), prev=refs[index];
    const rir=set?.rir_is_open_ended?'4+':String(set?.rir ?? '');
    const editor=index===undefined ? `<p class="compact-complete">${count?'✓ Todas las series registradas':'Sin series previstas'}</p>` :
        `<form data-compact-set="${index}">
            <div class="compact-caption"><strong>Serie ${index+1}</strong>
            <span>${prev?'Anterior · '+esc(utils.formatDate(prev.date))+rirText(prev):'Sin referencia anterior'}</span></div>
            <div class="compact-fields">
                <label>Peso (kg)<input name="load" id="load_${index}" inputmode="decimal" enterkeyhint="next" aria-label="Carga en kg de la serie ${index+1}" value="${esc(set?.load ?? goal?.load ?? '')}" required></label>
                <label>Repeticiones<input name="reps" id="reps_${index}" inputmode="numeric" enterkeyhint="go" aria-label="Repeticiones de la serie ${index+1}" value="${esc(set?.reps || goal?.reps || '')}" required></label>
            </div>
            <div class="compact-caption"><span>RIR opcional${Number.isInteger(goal?.target_rir)?' · objetivo '+goal.target_rir:''}</span><output aria-live="polite"></output></div>
            <div class="compact-rir" role="group" aria-label="Repeticiones en reserva">
            ${['0','1','2','3','4','4+'].map(v=>`<button type="button" data-effort="${v}" aria-label="RIR ${v}" aria-pressed="${v===rir}">${v}</button>`).join('')}
            </div>
            <button type="submit" class="primary w-full">Registrar serie ${index+1}</button>
        </form>`;
    return `<section class="compact-exercise">
        <div class="compact-caption"><span>${esc(name)}</span><span id="session_chrono">${session.session_completion.started_at?'…':'Sin iniciar'}</span></div>
        <div class="card">
            <div class="compact-row compact-heading"><span>#</span><span>Plan</span><span>Anterior</span><span>Hoy</span></div>
            ${rows}${editor}
        </div>
        ${index===undefined && count<50?`<button class="secondary w-full mb-s" data-action="addSet" ${attrs}>+ Serie extra</button>`:''}
    </section>`;
}

export function bindCompact(ui,session,ex,refs,wId) {
    const form=ui.app.querySelector?.('[data-compact-set]');
    if (!form?.elements) return;
    const i=Number(form.dataset.compactSet);
    const read=()=>{
        const load=form.elements.load.value.trim();
        const reps=form.elements.reps.value.trim();
        return {
            load:/^(?:[0-9]+(?:[.,][0-9]+)?|[.,][0-9]+)$/.test(load) ? utils.parseDecimal(load) : null,
            reps:/^[0-9]+$/.test(reps) ? Number(reps) : null
        };
    };
    const refresh=()=>{form.querySelector('output').textContent=difference(refs[i],read());};
    form.addEventListener('input',refresh);
    refresh();
    form.elements.load.addEventListener('keydown',e=>{
        if(e.key==='Enter'){e.preventDefault();form.elements.reps.focus();form.elements.reps.select();}
    });
    const choices=form.querySelectorAll('[data-effort]');
    for(const choice of choices) choice.addEventListener('click',()=>{
        const selected=choice.getAttribute('aria-pressed')==='true';
        for(const b of choices) b.setAttribute('aria-pressed',String(b===choice && !selected));
    });
    form.addEventListener('submit',async e=>{
        e.preventDefault();
        const button=form.querySelector('[type="submit"]');
        if(button.disabled || session.session_completion.status!=='in_progress' || ex.execution.sets[i]?.reps>0) return;
        const {load,reps}=read();
        if(!Number.isFinite(load) || load<0 || load>2000) return ui.toast('Introduce un peso entre 0 y 2000 kg');
        if(!Number.isInteger(reps) || reps<1 || reps>200) return ui.toast('Introduce de 1 a 200 repeticiones enteras');
        const effort=form.querySelector('[data-effort][aria-pressed="true"]')?.dataset.effort;
        button.disabled=true;
        try {
            const saved=await logic.updateSet(wId,session.session_id,ex.exercise_id,i,{
                load,reps,rir:effort ? Number(effort[0]) : null,rir_is_open_ended:effort==='4+'
            });
            if(!saved) return;
            utils.haptic(15);
            const seconds=restSeconds(ex);
            if(seconds) restTimer.start(seconds);
            ui._lastRenderKey=null;
            await ui.render();
            ui.app.querySelector?.('.compact-exercise form, .compact-complete')?.scrollIntoView?.({block:'nearest'});
        } finally { button.disabled=false; }
    });
}

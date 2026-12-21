import { entries } from './library.js';
import { buildVariantKeyForExercise, resolveMachine } from './exerciseCatalog.js';

import { utils } from './utils.js';
import { catalogPicker, machineDetails } from './catalogPicker.js';

const esc=utils.esc;
const restKey = ex=>'rest14:'+(ex.canonical_exercise_id || ex.exercise_id);
export function restSeconds(ex) {
    const n=Number(localStorage.getItem(restKey(ex)) ?? localStorage.getItem('rest14') ?? 90);
    return n===0 ? 0 : Number.isInteger(n) && n>=10 && n<=600 ? n : 90;
}

export function gymPanel(db,ex,plan) {
    const key=buildVariantKeyForExercise(ex,db.catalogs);
    let prev=null;
    for (const w of Object.values(db.weeks)) for (const s of w.sessions || []) {
        const date=s.session_completion?.completed_at;
        if (s.session_completion?.status!=='completed' || !date || (prev && prev.date>date)) continue;
        for (const other of s.exercises || []) {
            const variant=buildVariantKeyForExercise(other,db.catalogs);
            for (const set of other.execution?.sets || []) {
                const actual=set.variant || variant;
                const linked=Object.hasOwn(db.catalogs?.library?.links || {},actual)?db.catalogs.library.links[actual]:actual;
                if (linked===key && set.reps>0 && Number.isFinite(set.load)) prev={...set,date};
            }
        }
    }
    const next=plan.find((p,i)=>!ex.execution.sets[i]?.reps);
    const gyms=Object.values(db.catalogs?.library?.gyms || {});
    const rest=(name,label,value,optional)=>`<label>${label}<input type="number" min="0" max="600" step="1" name="${name}" placeholder="${optional?'Usar general':'90'}" value="${esc(value)}"></label>`;
    return `<section class="library card" id="gym-panel">
    ${next?`<p data-next-goal><b>Objetivo</b> · ${esc(next.load ?? '—')} kg × ${esc(next.reps)}${Number.isInteger(next.target_rir)?' · RIR '+next.target_rir:''}</p>`:''}
    <p>${prev?`<b>Última serie</b> · ${esc(utils.formatDate(prev.date))}<br>${prev.load} kg × ${prev.reps} · RIR ${prev.rir ?? '—'}${prev.rir_is_open_ended?'+':''}`:'Sin historial comparable'}</p>
    <details><summary>Modo gimnasio y descanso · ${restSeconds(ex) ? restSeconds(ex)+' s' : 'desactivado'}</summary>
    <label class="lib-check"><input type="checkbox" name="large" ${localStorage.getItem('gym14')==='1'?'checked':''}>Controles grandes</label>
    <small>De 10 a 600 segundos. Usa 0 para desactivar.</small>
    ${rest('default','Descanso general',localStorage.getItem('rest14') ?? '90')}
    ${rest('specific','Solo este ejercicio',localStorage.getItem(restKey(ex)) ?? '',true)}
    <button class="secondary" type="button" data-rest-save>Guardar descanso</button></details>
    <details><summary>Cambiar equipo</summary>
    <label>Gimnasio<select name="facility"><option value="">Todo el material</option>${gyms.map(g=>`<option value="${esc(g.id)}" ${localStorage.getItem('facility14')===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>
    <div data-equipment></div>
    <p>Solo cambia el equipo de las próximas series. Revisa la carga en la nueva máquina.</p>
    <button type="button" class="secondary" data-switch>Aplicar cambio</button></details></section>`;
}

export function bindGym(ui,db,ex,onSwitch) {
    const panel=ui.app.querySelector?.('#gym-panel');
    if (!panel?.querySelector) return;
    const field=n=>panel.querySelector('[name="'+n+'"]');
    const large=()=>ui.app.classList.toggle('gym-large',field('large').checked);
    large();
    field('large').addEventListener('change',()=>{localStorage.setItem('gym14',field('large').checked?'1':'0');large();});
    panel.querySelector('[data-rest-save]').addEventListener('click',()=>{
        const a=field('default').value, b=field('specific').value;
        if (!a || [a,b].some(v=>v && !(+v===0 || (Number.isInteger(+v) && +v>=10 && +v<=600)))) return ui.toast('Usa 0 o entre 10 y 600 segundos');
        localStorage.setItem('rest14',a);
        if (b) localStorage.setItem(restKey(ex),b); else localStorage.removeItem(restKey(ex));
        panel.querySelector('summary').textContent='Modo gimnasio y descanso · '+(restSeconds(ex)?restSeconds(ex)+' s':'desactivado');
        ui.toast('Descanso guardado');
    });
    const machines=entries(db.catalogs,'machines');
    const update=()=>{
        const gym=db.catalogs?.library?.gyms?.[field('facility').value];
        const current=resolveMachine(ex,db.catalogs).key;
        const equivalent=machines.find(m=>m.id===current)?.equivalent;
        const choices=machines.filter(m=>!m.archived && m.id!==current && m.id!=='general' && (!gym || gym.machines.includes(m.id)));
        choices.sort((a,b)=>Number(b.id===equivalent)-Number(a.id===equivalent));
        panel.querySelector('[data-equipment]').innerHTML=`<select name="swap" aria-label="Nuevo equipo"><option value="">Elegir equipo</option>${current!=='general'?'<option value="general">Sin máquina</option>':''}${choices.map(m=>`<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('')}</select>`;
        const describe=machineDetails(machines);
        catalogPicker(field('swap'),'Cambiar equipo',id=>{
            const info=describe(id);
            if (id && id===equivalent) info.detail='Equipo equivalente · '+info.detail;
            return info;
        });
    };
    update();
    field('facility').addEventListener('change',()=>{localStorage.setItem('facility14',field('facility').value);update();});
    panel.querySelector('[data-switch]').addEventListener('click',async()=>{
        if (!field('swap').value) return ui.toast('Selecciona el nuevo equipo');
        try { await onSwitch(field('swap').value); } catch(e) {ui.toast(e.message);}
    });
}

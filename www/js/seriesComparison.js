import { buildVariantKeyForExercise, resolveMachine } from './exerciseCatalog.js';
import { utils } from './utils.js';

const kind=set=>set?.drop?'drop':set?.is_extra?'extra':'plan';
function slot(sets,index) {
    const set=sets[index], type=kind(set);
    if(type==='plan' && Number.isInteger(set?.plan_index)) return 'plan:'+set.plan_index;
    let n=0;
    for(let i=0;i<index;i++) {
        const previous=sets[i];
        if(kind(previous)!==type) continue;
        n=type==='plan' && Number.isInteger(previous?.plan_index) ? previous.plan_index+1 : n+1;
    }
    return type+':'+n;
}

// Only completed sessions before this one qualify. Grouped histories may still
// contain different machines, so resolve the original equipment before matching.
export function seriesReferences(db,session,exercise,length) {
    const raw={machines:db.catalogs?.machines};
    const identity=(ex,set)=>JSON.stringify([set?.variant || buildVariantKeyForExercise(ex,raw),
        set?.equipment_id || resolveMachine(ex,raw).key]);
    const sets=exercise.execution?.sets || [];
    const current=Array.from({length},(_,i)=>identity(exercise,sets[i]));
    const needed=new Set(current);
    const cutoff=Date.parse(session?.session_completion?.completed_at || session?.session_completion?.started_at) || Date.now()+1;
    const latest=new Map();
    for(const week of Object.values(db.weeks || {})) for(const past of week.sessions || []) {
        const c=past.session_completion;
        const time=Date.parse(c?.completed_at);
        if (past===session || c?.status!=='completed' || !Number.isFinite(time) || time>=cutoff) continue;
        for(const ex of past.exercises || []) {
            const previous=ex.execution?.sets || [];
            previous.forEach((s,i)=>{
                if (!(s?.reps>0)) return;
                const id=identity(ex,s);
                if (!needed.has(id)) return;
                const found=latest.get(id);
                if (found && found.time>time) return;
                if (!found || found.time<time) latest.set(id,{time,date:c.completed_at,items:new Map()});
                const items=latest.get(id).items;
                const key=slot(previous,i);
                // Ambiguous repeated blocks should not suggest an arbitrary result.
                items.set(key,items.has(key)?null:s);
            });
        }
    }
    return current.map((id,i)=>{
        const prior=latest.get(id);
        const set=prior?.items.get(slot(sets,i));
        return set ? {...set,date:prior.date} : null;
    });
}

const fmt=n=>Number(n.toFixed(3)).toLocaleString('es-ES',{maximumFractionDigits:3});
export function difference(previous,actual) {
    if (!previous || !(actual?.reps>0)) return '';
    const delta=(a,b,unit)=>{
        const diff=+(a-b).toFixed(3);
        return (diff>0?'+':'')+fmt(diff)+' '+unit;
    };
    const comparable=Number.isFinite(actual.load) && Number.isFinite(previous.load);
    if (comparable && actual.load===previous.load && actual.reps===previous.reps) return 'Igual que antes';
    return [comparable?delta(actual.load,previous.load,'kg'):'',delta(actual.reps,previous.reps,'rep.')].filter(Boolean).join(' · ');
}

export function referenceHtml(prior,actual,i) {
    if (!prior) return '<div class="ref16 muted16">Sin serie anterior equivalente</div>';
    const kg=Number.isFinite(prior.load)?fmt(prior.load)+' kg':'— kg';
    const rir=Number.isInteger(prior.rir)?' · RIR '+prior.rir+(prior.rir_is_open_ended?'+':''):'';
    return `<div class="ref16"><span>Anterior · ${utils.esc(utils.formatDate(prior.date))}</span>
        <strong>${kg} × ${prior.reps}${rir}</strong>
        <span data-delta16="${i}" aria-live="polite">${difference(prior,actual)}</span></div>`;
}

export function bindDifferences(root,refs,ex) {
    if (!root?.addEventListener) return;
    root.addEventListener('change',e=>{
        const match=/^(reps|load)_(\d+)$/.exec(e.target.id);
        if (!match) return;
        const i=Number(match[2]);
        const out=root.querySelector('[data-delta16="'+i+'"]');
        if (out) out.textContent=difference(refs[i],{...ex.execution.sets[i],[match[1]]:utils.parseDecimal(e.target.value)});
    });
}

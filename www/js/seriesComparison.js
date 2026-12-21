import { buildVariantKeyForExercise, normalizeVariantKey, resolveMachine } from './exerciseCatalog.js';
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

// Keep the recorded machine when the user switched equipment mid-session.
function describe(ex, catalogs) {
    const raw={machines:catalogs.machines};
    const machine=resolveMachine(ex,raw);
    const variant=buildVariantKeyForExercise(ex,raw);
    const {links={},prefs={},variants={}}=catalogs.library || {};
    return set=>{
        const key=set?.variant || variant;
        const equipment=set?.equipment_id || (machine.key==='general' && ex.machine_id ? ex.machine_id : machine.key);
        const suffix='-'+equipment;
        const canonical=variants[key]?.exercise || (key.endsWith(suffix) ? key.slice(0,-suffix.length) : key);
        const pref=prefs['machines:'+equipment];
        return {
            key, normalized:normalizeVariantKey(key), equipment, canonical, equivalent:pref?.equivalent,
            group:Object.hasOwn(links,key) ? links[key] : key,
            name:pref?.name || set?.equipment_name || (equipment===machine.key ? machine.name : equipment)
        };
    };
}

function matchRank(a,b) {
    if (a.normalized===b.normalized && a.equipment===b.equipment) return 3;
    if (a.key!==b.key && a.group===b.group) return 2;
    if (a.canonical===b.canonical && a.equipment!==b.equipment &&
        (a.equivalent===b.equipment || b.equivalent===a.equipment)) return 1;
    return 0;
}

export function seriesReferences(db,session,exercise,length) {
    const catalogs=db.catalogs || {};
    const sets=exercise.execution?.sets || [];
    const current=describe(exercise,catalogs);
    const targets=new Map();
    const results=Array(length).fill(null);
    for(let i=0;i<length;i++) {
        const key=slot(sets,i);
        if (!targets.has(key)) targets.set(key,[]);
        targets.get(key).push({index:i,identity:current(sets[i]),rank:0,time:0});
    }
    const completion=session?.session_completion;
    // Older versions started the clock on preview, sometimes days in advance.
    const cutoff=completion?.status==='completed'
        ? Date.parse(completion.completed_at || completion.started_at) : Date.now()+1;
    if (!Number.isFinite(cutoff)) return results;
    for(const week of Object.values(db.weeks || {})) for(const past of week.sessions || []) {
        const c=past.session_completion;
        const date=c?.completed_at || c?.started_at;
        const time=Date.parse(date);
        if (past===session || c?.status!=='completed' || !Number.isFinite(time) || time>=cutoff) continue;
        for(const ex of past.exercises || []) {
            const previous=ex.execution?.sets || [];
            if (!previous.length) continue;
            const source=describe(ex,catalogs);
            previous.forEach((s,i)=>{
                if (!Number.isFinite(s?.reps) || s.reps<=0) return;
                const candidates=targets.get(slot(previous,i));
                if (!candidates) return;
                const from=source(s);
                for(const target of candidates) {
                    const rank=matchRank(target.identity,from);
                    if (!rank || rank<target.rank || (rank===target.rank && time<target.time)) continue;
                    const ambiguous=rank===target.rank && time===target.time;
                    target.rank=rank;
                    target.time=time;
                    const origin=rank===3 ? '' : (rank===2 ? 'Historial agrupado' : 'Equipo equivalente')+' · '+from.name;
                    results[target.index]=ambiguous ? null : {...s,date,origin};
                }
            });
        }
    }
    return results;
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
        ${prior.origin ? `<small>${utils.esc(prior.origin)}</small>` : ''}
        <strong>${kg} × ${utils.esc(String(prior.reps))}${rir}</strong>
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

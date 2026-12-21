import { entries } from './library.js';
import { normalizeCatalogKey as norm } from './exerciseCatalog.js';
import { utils } from './utils.js';
import { analytics } from './analytics.js';
import { shareSummary } from './sessionSummary.js';

const esc=utils.esc;
const day=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
const names={pecho:'Pecho',espalda:'Espalda',hombros:'Hombros',biceps:'Bíceps',triceps:'Tríceps',antebrazo:'Antebrazo',core:'Abdomen',core_posterior:'Lumbar',gluteos:'Glúteos',cuadriceps:'Cuádriceps',isquiotibiales:'Isquiotibiales',pantorrilla:'Pantorrilla',cadera:'Cadera'};
const zones={
    hombros:'M43 40 Q23 40 22 63 L34 58 Z',
    antebrazo:'M16 91 Q8 101 5 129 L13 130 L25 95Z',
    cadera:'M35 105 L43 108 L35 137 L29 126Z',
    pantorrilla:'M32 194 Q24 209 36 246 L44 246 L46 197 Z'
};
const front={...zones,
    pecho:'M59 44 L44 41 L34 60 Q38 74 59 68 Z',
    biceps:'M22 64 L33 60 Q34 82 24 93 L16 89Z',
    core:'M59 71 L39 71 L44 106 L59 128Z',
    cuadriceps:'M43 111 L58 131 L49 188 L32 187 Q24 153 43 111Z'};
const back={...zones,
    espalda:'M59 35 L45 40 L34 59 L42 91 L59 78Z',
    triceps:front.biceps,core_posterior:'M59 81 L42 94 L43 105 L59 112 Z',
    gluteos:'M59 115 L42 107 Q30 121 34 139 Q47 149 59 138Z',
    isquiotibiales:'M32 141 Q42 149 58 141 L48 191 L32 191Z'};
const shade=n=>n>=10?'#117460':n>=5?'#39aa90':n?'#91d5c3':'#d6ddd9';
function figure(parts,groups) {
    return `<svg viewBox="0 0 120 265" aria-hidden="true"><ellipse cx="60" cy="17" rx="14" ry="17" fill="#b9c5be"/>
    ${[false,true].map(flip=>`<g transform="${flip?'translate(120 0) scale(-1 1)':'translate(0 0)'}">
    <path fill="#b9c5be" d="M60 26H52L51 34 33 41 22 55 14 92 3 133 1 148 10 151 16 127 26 94 35 73 38 99 28 130 31 182 29 211 36 245 26 260 48 260 45 235 51 185 60 137Z"/>
    ${Object.entries(parts).map(([id,path])=>`<path data-muscle="${id}" d="${path}" fill="${shade(groups.get(id)?.now || 0)}" stroke="#fff" stroke-width="1"/>`).join('')}</g>`).join('')}</svg>`;
}

export function activity(db,now=new Date()) {
    const groups=new Map(), active=new Map();
    const lookup=new Map(entries(db.catalogs,'exercises').map(x=>[x.id,x.group]));
    const today=day(now), start=today-(now.getDay()+6)%7;
    const month=day(new Date(now.getFullYear(),now.getMonth(),1));
    const quarter=day(new Date(now.getFullYear(),3*Math.floor(now.getMonth()/3),1));
    const stats={month:0,quarter:0,sets:0,volume:0,active,groups,today,start};
    for (const w of Object.values(db.weeks || {})) for (const s of w.sessions || []) {
        const c=s.session_completion;
        if (c?.status!=='completed' || !c.completed_at) continue;
        const d=day(new Date(c.completed_at));
        if (!Number.isFinite(d) || d>today) continue;
        active.set(d,(active.get(d)||0)+1);
        if (d>=month) stats.month++;
        if (d>=quarter) stats.quarter++;
        for (const e of s.exercises || []) {
            const raw=norm(lookup.get(e.canonical_exercise_id || e.exercise_id?.split('-')[0]) || e.group || 'sin clasificar');
            const id=new Map([['pectorales','pecho'],['abdominales','core'],['gemelos','pantorrilla'],['dorsales','espalda'],['deltoides','hombros']]).get(raw) || raw;
            const sets=(e.execution?.sets || []).filter(r=>r.reps>0);
            if (!sets.length) continue;
            const volume=sets.reduce((n,r)=>n+r.reps*(r.load || 0),0);
            if (d>=month) {stats.sets+=sets.length;stats.volume+=volume;}
            if (!groups.has(id)) groups.set(id,{now:0,previous:0,last:d,rows:[]});
            const group=groups.get(id);
            if (d>=start) group.now+=sets.length;
            else if (d>=start-7) group.previous+=sets.length;
            group.last=Math.max(group.last,d);
            group.rows.push({d,name:e.name,sets:sets.length,volume});
        }
    }
    return stats;
}
const dateLabel=d=>new Date(d*86400000).toLocaleDateString('es-ES',{timeZone:'UTC'});
const label=id=>Object.hasOwn(names,id)?names[id]:id.replaceAll('_',' ');
export function activityHtml(db,selected) {
    const a=activity(db), groups=a.groups;
    const ids=[...new Set([...groups.keys(),...Object.keys(names)])].sort((x,y)=>(groups.get(y)?.now||0)-(groups.get(x)?.now||0));
    const target=(id,title)=>{
        const value=Number(localStorage.getItem('sessions15'+id)) || (id==='month'?12:36);
        return `<label>${title} · ${a[id]} de <input type="number" min="1" max="999" data-goal15="${id}" value="${value}"> sesiones</label><progress value="${a[id]}" max="${value}"></progress>`;
    };
    const obs=selected?analytics.getExerciseHistory(selected):[];
    const best=new Map();
    for (const r of obs) best.set(r.reps,Math.max(best.get(r.reps)||0,r.load));
    const windows=[4,8,12].map(n=>{
        const within=obs.filter(r=>day(new Date(r.date+'T12:00:00'))>a.today-n*7);
        const first=within.at(-1),last=within[0];
        const max=date=>Math.max(...within.filter(r=>r.date===date).map(r=>r.load));
        return `<p><b>${n} semanas</b> · ${first ? max(first.date)+' → '+max(last.date)+' kg · '+within.length+' series':'Sin datos'}</p>`;
    });
    return `<section class="card muscle15"><h3>Mapa muscular</h3><p>Series esta semana · desde ${dateLabel(a.start)}</p>
    <div class="figures15">${figure(front,groups)}${figure(back,groups)}</div>
    <div class="scale15">${[0,1,5,10].map((n,i)=>`<span><i style="background:${shade(n)}"></i>${['0','1–4','5–9','10+'][i]}</span>`).join('')}</div>
    <select aria-label="Grupo muscular" data-zone15>${ids.map(id=>`<option value="${esc(id)}">${esc(label(id))} · ${groups.get(id)?.now || 0}</option>`).join('')}</select>
    <div aria-live="polite" data-muscle-info></div><small>Sesiones completadas · solo el grupo principal</small></section>
    <details class="card habits15"><summary>Constancia y objetivos</summary>
    <p>Últimas 12 semanas · lunes a domingo</p>
    <div class="days15">${Array.from({length:84},(_,i)=>{
        const d=a.start-77+i;
        return `<span title="${dateLabel(d)} · ${a.active.get(d)||0} sesiones" style="background:${d>a.today?'transparent':shade((a.active.get(d)||0)*5)}"></span>`;
    }).join('')}</div>${target('month','Mes')}${target('quarter','Trimestre')}
    <button class="secondary w-full" data-share15>Compartir resumen mensual</button></details>
    <details class="card"><summary>Progresión y récords por repeticiones</summary>
    <p>${esc(obs[0]?.display_name || 'Elige una variante')} · ${esc(obs[0]?.equipment_name || '')}</p>
    <small>Carga máxima de la primera y última fecha registrada</small>${windows.join('')}
    ${[...best].sort(([x],[y])=>x-y).map(([n,kg])=>`<p>${n} rep. · ${kg} kg</p>`).join('')}
    <h3>Temporadas · todas las variantes</h3>${Object.values(db.seasons||{}).map(s=>{
        const m=analytics.summarize(db,null,analytics.periodBounds('season:'+s.season_id,db.seasons));
        return `<p>${esc(s.name)} · ${m.completed_sessions} sesiones · ${m.tonnage} kg</p>`;
    }).join('') || 'No hay temporadas'}</details>`;
}

export function bindActivity(ui,db) {
    const root=ui.app.querySelector?.('.analytics-view');
    if (!root?.querySelector) return;
    const select=root.querySelector('[data-zone15]');
    if (!select) return;
    const a=activity(db);
    const show=id=>{
        select.value=id;
        const group=a.groups.get(id);
        root.querySelectorAll('[data-muscle]').forEach(p=>p.classList.toggle('picked',p.dataset.muscle===id));
        root.querySelector('[data-muscle-info]').innerHTML=group?`
        <b>${esc(label(id))}</b> · ${a.today===group.last?'Hoy':'Hace '+(a.today-group.last)+' días'}
        <p>Semana anterior · ${group.previous} series</p>
        <details><summary>Historial de ejercicios</summary>${group.rows.sort((x,y)=>y.d-x.d).map(r=>`<p>${dateLabel(r.d)} · ${esc(r.name)} · ${r.sets} series · ${+r.volume.toFixed(1)} kg</p>`).join('')}</details>`:'Sin series registradas';
    };
    show(select.value);
    root.querySelector('.figures15').addEventListener('click',e=>{if(e.target.dataset.muscle)show(e.target.dataset.muscle);});
    select.addEventListener('change',()=>show(select.value));
    root.querySelectorAll('[data-goal15]').forEach(input=>input.addEventListener('change',()=>{
        if (!input.value || !input.validity.valid) {input.value=input.defaultValue;return;}
        localStorage.setItem('sessions15'+input.dataset.goal15,input.value);
        input.defaultValue=input.value;
        input.parentElement.nextElementSibling.max=+input.value;
    }));
    root.querySelector('[data-share15]').addEventListener('click',async()=>{
        try {await shareSummary({monthly:true,title:new Date().toLocaleDateString('es-ES',{month:'long',year:'numeric'}),date:new Date().toISOString().slice(0,7),month:a.month,sets:a.sets,volume:Math.round(a.volume)});}
        catch(e){if(e.name!=='AbortError')ui.toast('No se pudo compartir el resumen');}
    });
}

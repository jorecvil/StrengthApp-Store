import { setupText } from './fastTraining.js';
import { checkpoint, recordImport } from './recovery.js';
import { bindPhoto, bindAlternatives } from './equipment.js';
import { catalogPicker, machineDetails } from './catalogPicker.js';
import { utils } from './utils.js';
import { backup } from './backup.js';
import { getDb, setDb, getState, setState } from './data.js';
import { addEntry, checkLimits, compactCatalog, draftCatalog, indexLibrary, keyOf, kinds, variantId } from './library.js';
import { normalizeCatalogKey as norm } from './exerciseCatalog.js';
import { catalogCSV, exportLibrary, previewLibrary } from './libraryExchange.js';
import { MAX_IMPORT_BYTES } from './config.js';

const esc = utils.esc;
const labels = ['Ejercicios','Máquinas','Variantes','Gimnasios'];
const names = ['ejercicio','máquina','variante','gimnasio'];
const btn = (action, label, id = '', css = 'secondary small') =>
    `<button type="button" class="${css}" data-lib="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const options = (rows, selected = '') => rows.map(r => `<option value="${esc(r.id)}" ${selected === r.id ? 'selected' : ''}>${esc(r.label || r.name)}</option>`).join('');
const field = (name, label, value = '', max = 100) => `<label>${label}<input name="${name}" maxlength="${max}" value="${esc(value)}"></label>`;
const filter = (name, title, values, active) => `<select aria-label="${title}" data-filter="${name}"><option value="">${title}</option>${options(values,active)}</select>`;
const unique = (rows, key) => [...new Set(rows.map(r => r[key]).filter(Boolean))].sort().map(id => ({ id, name:id }));
const empty = () => ({ type:'exercises', q:'', limit:25, selected:new Set() });
let state = empty();
let pending = null;

export function openLibrary(ui, session = false) {
    state = empty();
    state.session = session;
    pending = null;
    setState({ ...getState(), view:'library', librarySession:session });
    ui._lastRenderKey = null;
    window.scrollTo?.({top:0,behavior:'instant'});
    return ui.render();
}

function editor(rows, row) {
    const { type } = state;
    const basic = type === 'exercises' || type === 'machines';
    let body = type !== 'variants' ? field('name','Nombre',row.name) : '';
    if (type === 'exercises') body += field('group','Grupo muscular',row.group,50) + field('pattern','Patrón',row.pattern,50);
    if (type === 'machines') body += field('brand','Fabricante',row.brand) + field('model','Modelo',row.model)
        +field('stepKg','Incremento en kg',row.stepKg)+field('seat','Asiento',row.seat)+field('backrest','Respaldo',row.backrest)+field('grip','Agarre',row.grip)
        +`<label>Equipo equivalente en otro gimnasio<select name="equivalent"><option value="">Ninguno</option>${options(rows.machines.filter(m=>m.id!==row.id && !m.archived),row.equivalent)}</select></label><small>Referencia personal. Los historiales se mantienen separados.</small>`;
    if (basic) body += field('aliases','Otros nombres, separados por comas',row.aliases?.join(', '),1000);
    if (type === 'gyms') body += `<fieldset><legend>Material disponible</legend>${rows.machines.filter(m => !m.archived || row.machines?.includes(m.id)).map(m =>
        `<label class="lib-check"><input name="material" type="checkbox" value="${esc(m.id)}" ${row.machines?.includes(m.id) ? 'checked':''}>${esc(m.label || m.name)}</label>`).join('')}</fieldset>`;
    if (type === 'variants') body = `<label>Ejercicio<select name="exercise">${options(rows.exercises.filter(r=>!r.archived))}</select></label>
        <label>Equipo<select name="machine"><option value="general">Sin máquina</option>${options(rows.machines.filter(r=>!r.archived))}</select></label>`;
    return `<section class="card"><h2>${row.id ? 'Editar' : 'Añadir'} ${names[kinds.indexOf(type)]}</h2>${body}
        <div class="lib-line">${btn('save','Guardar',row.id,'primary')}${btn('cancel','Cancelar')}</div></section>`;
}

function detail(rows, row) {
    const type = state.type;
    const variants = rows.variants.filter(v => type === 'exercises' ? v.exercise === row.id : v.machine === row.id);
    const link = rows.variants.find(v => v.id === row.link);
    return `<section class="card"><h2>${esc(row.label || row.name)}</h2>
        <p class="text-muted">${esc(row.id)} ${btn('copyId','Copiar ID',row.id,'ghost small')}</p>
        <p>${esc([row.group,row.pattern,row.brand,row.model,...(row.aliases || [])].filter(Boolean).join(' · '))}</p>
        ${type === 'gyms' ? `<p>${rows.machines.filter(m => row.machines.includes(m.id)).map(m => esc(m.label || m.name)).join(' · ') || 'Sin material'}</p>` :
        `<p>${row.count} ${row.count===1?"sesión":"sesiones"} · ${row.last ? 'Último uso ' + esc(utils.formatDate(row.last)) : 'Sin completar'}</p>`}
        ${type==='machines'?`<p>${esc(setupText(row))}</p>${row.equivalent?'<p>Equivalente · '+esc(rows.machines.find(m=>m.id===row.equivalent)?.name || row.equivalent)+'</p>':''}<details><summary>Foto de la máquina</summary>
            <img data-preview hidden class="w-full" alt="Foto del equipo">
            <label>Añadir o reemplazar foto<input type="file" data-photo accept="image/jpeg,image/png,image/webp"></label>
            <p>Solo en este dispositivo. Se excluye de las copias JSON y de ChatGPT.</p>
            <button type="button" class="ghost" hidden data-remove-photo>Eliminar foto</button></details>`:''}
        ${type==='variants' && row.pattern?`<details><summary>Alternativas por patrón · ${esc(row.pattern)}</summary>
        <label>Material disponible<select name="alternativesGym"><option value="">Todos los gimnasios</option>${options(rows.gyms)}</select></label>
        <div data-alternatives></div></details>`:''}
        <div class="lib-line">${type !== 'variants' ? btn('edit','Editar',row.id) : ''}
        ${!row.custom && ['exercises','machines'].includes(type) ? btn('resetEntry','Restablecer ficha original',row.id) : ''}
        ${btn('archive',row.archived ? 'Restaurar':'Archivar',row.id)}
        ${btn('favorite',row.favorite ? 'Quitar favorito':'Favorito',row.id)}
        ${type === 'gyms' ? btn('compact','Catálogo para ChatGPT',row.id) : ''}
        ${type === 'variants' ? btn('history','Historial',row.link || row.id) : ''}
        ${state.session && !row.archived && ['exercises','variants'].includes(type) ? btn('use','Usar en sesión',row.id,'primary') : ''}</div>
        ${type === 'variants' ? link ? `<p>Historial agrupado con ${esc(link.name)}</p>${btn('unlink','Separar historial',row.id)}` :
        `<details><summary>Agrupar una variante duplicada</summary><p>Elige el historial de destino. Las series originales se conservan.</p>
         ${row.similar?.length ? '<p>Hay otras variantes con el mismo nombre. Revisa los identificadores antes de agrupar.</p>' : ''}
         <select name="destination" aria-label="Variante de destino"><option value="">Elegir destino</option>${options(rows.variants.filter(v => v.id !== row.id && !v.link).sort((a,b)=>Number(b.exercise===row.exercise)-Number(a.exercise===row.exercise)))}</select>${btn('link','Revisar agrupación',row.id)}</details>` : ''}
        ${variants.length && ['exercises','machines'].includes(type) ? '<h3>Variantes</h3>' + variants.map(v=>btn('variant',v.name,v.id)).join(' ') : ''}
        <div class="lib-line">${btn('cancel','Volver al listado')}</div></section>`;
}

function results(rows) {
    const { type, selected, status, gym, group, pattern, origin, machine } = state;
    const gymRow = rows.gyms.find(g=>g.id === gym);
    const tokens = norm(state.q).split('_');
    const list = rows[type].filter(r => (status === 'archived' ? r.archived : !r.archived) &&
        (status !== 'favorite' || r.favorite) && (!origin || !!r.custom === (origin === 'custom')) &&
        (!group || r.group === group) && (!pattern || r.pattern === pattern) &&
        (!machine || r.machine === machine) && (!gymRow || gymRow.machines.includes(type === 'variants' ? r.machine : r.id)) &&
        tokens.every(t => r.search.includes(t)));
    return `<div class="lib-line"><small>${list.length} ${list.length===1?'resultado':'resultados'}</small>${selected.size ? btn('bulk', (status === 'archived' ? 'Restaurar ' : 'Archivar ') + selected.size) : ''}
        ${selected.size && type === 'machines' ? `<select aria-label="Gimnasio de destino" name="gym"><option value="">Gimnasio…</option>${options(rows.gyms)}</select>${btn('addGym','Añadir selección')}` : ''}
        ${selected.size && type === 'exercises' ? field('bulkGroup','Grupo muscular','',50) + btn('classify','Asignar grupo') : ''}</div>
        ${list.slice(0,state.limit).map(r=>`<div class="lib-row">
            <input type="checkbox" aria-label="Seleccionar ${esc(r.label || r.name)}" data-pick="${esc(r.id)}" ${selected.has(r.id)?'checked':''}>
            <button class="ghost" data-lib="detail" data-id="${esc(r.id)}"><strong>${esc(r.label || r.name)}</strong>
            <small>${esc([r.group,r.brand,r.model,r.link ? 'Agrupada' : r.similar?.length ? 'Posible duplicado' : '',type === 'gyms' ? r.machines.length + ' equipos' : r.count + (r.count===1?' sesión':' sesiones')].filter(Boolean).join(' · '))}</small></button>
            <button class="ghost" aria-label="Favorito ${esc(r.label || r.name)}" aria-pressed="${!!r.favorite}" data-lib="favorite" data-id="${esc(r.id)}">${r.favorite?'★':'☆'}</button>
        </div>`).join('') || '<p>Sin resultados. Puedes añadir una ficha o cambiar los filtros.</p>'}
        ${list.length > state.limit ? btn('more','Ver más') : ''}`;
}

function listHtml(rows) {
    const t = state.type, all = rows[t];
    return `<div class="lib-tabs">${kinds.map((k,i)=>btn('tab',labels[i],k,k===t?'primary':'secondary')).join('')}</div>
        <div class="lib-line">${btn('new','+ Añadir ' + names[kinds.indexOf(t)],'','primary small')}${btn('exchange','Importar / exportar')}</div>
        <input type="search" aria-label="Buscar en la biblioteca" placeholder="Buscar por nombre, alias o ID" value="${esc(state.q)}">
        <div class="lib-filters">
        ${filter('status','Activos',[{id:'favorite',name:'Favoritos'},{id:'archived',name:'Archivados'}],state.status)}
        ${['exercises','machines'].includes(t) ? filter('origin','Todos los orígenes',[{id:'base',name:'Incluidos'},{id:'custom',name:'Personales'}],state.origin) : ''}
        ${['machines','variants'].includes(t) ? filter('gym','Todos los gimnasios',rows.gyms,state.gym) : ''}
        ${['exercises','variants'].includes(t) ? filter('group','Todos los grupos',unique(all,'group'),state.group)+filter('pattern','Todos los patrones',unique(all,'pattern'),state.pattern) : ''}
        ${t==='variants' ? filter('machine','Todos los equipos',rows.machines,state.machine) : ''}</div>
        <div id="lib-results">${results(rows)}</div>`;
}

function exchangeHtml(rows) {
    return `<section class="card"><h2>Preparar un plan</h2>
        <label>Material disponible<select name="gym"><option value="">Todo el catálogo activo</option>${options(rows.gyms.filter(g=>!g.archived))}</select></label>
        <div class="lib-line">${btn('compact','JSON para ChatGPT')}${btn('copy','Copiar catálogo')}</div></section>
        <section class="card"><h2>Gestionar biblioteca</h2>
        <p>El JSON conserva las fichas personales y las relaciones. El CSV permite editar en una hoja de cálculo. Deja el ID en blanco para nuevas filas.</p>
        <div class="lib-line">${btn('json','Exportar JSON')}${btn('csv','Exportar CSV')}</div>
        <label>Importar JSON o CSV<input type="file" accept=".json,.csv,text/csv,application/json"></label>
        ${pending ? `<p>${pending.changes.length} cambios</p><ul>${pending.changes.map(v=>'<li>'+esc(v)+'</li>').join('')}</ul>${btn('apply','Confirmar importación','','primary')}` : ''}
        ${btn('cancel','Volver')}</section>`;
}

export function renderLibrary(ui) {
    const db = getDb(), rows = indexLibrary(db);
    const { type } = state;
    const current = rows[type].find(r=>r.id===state.id);
    const html = state.edit ? editor(rows,current || {}) : current ? detail(rows,current) : state.exchange ? exchangeHtml(rows) : listHtml(rows);
    ui.app.innerHTML = `<header>${btn('back','← Volver','','ghost')}<h3>Biblioteca</h3></header><main class="container library">${html}</main>`;
    const root = ui.app.querySelector('.library');
    catalogPicker(root.querySelector('select[name="equivalent"]'),'Equipo equivalente',machineDetails(rows.machines));
    catalogPicker(root.querySelector('select[name="machine"]'), 'Elegir máquina', machineDetails(rows.machines));
    if (current && type === 'variants' && !state.edit) {
        const variants = new Map(rows.variants.map(v=>[v.id,v]));
        const equipment = machineDetails(rows.machines);
        catalogPicker(root.querySelector('select[name="destination"]'), 'Agrupar con otra variante', id => {
            const v = variants.get(id);
            if (!v) return {};
            const machine = equipment(v.machine);
            return {
                label: v.name.endsWith(' · ' + v.machine) ? v.name.slice(0,-v.machine.length-3) : v.name,
                detail:[v.exercise === current.exercise && 'Mismo ejercicio',v.count + (v.count===1?' sesión':' sesiones'),v.archived && 'Archivada',id].filter(Boolean).join(' · '),
                photoId:machine.photoId,
                keywords:[machine.detail,machine.keywords].join(' ')
            };
        });
    }
    if (current && !state.edit && type==='machines') bindPhoto(root,current.id,ui);
    if (current && !state.edit && type==='variants') bindAlternatives(root,rows,current);
    const value = name => root.querySelector('[name="'+name+'"]')?.value.trim() || '';
    const redraw = async () => {
        ui._lastRenderKey = null;
        await ui.render();
        const top = state.id || state.edit || state.exchange ? 0 : state.scroll || 0;
        window.scrollTo?.({top,behavior:'instant'});
    };
    const refresh = () => { root.querySelector('#lib-results').innerHTML = results(rows); };
    const exit = async () => {
        const { actions } = await import('./actions.js');
        return state.session ? actions.openSession(getState().activeSessionId) : actions.goHome();
    };
    ui.app.querySelector('header [data-lib="back"]').addEventListener('click', () => {
        if (state.edit || state.id || state.exchange) { state.edit=false; state.id=''; state.exchange=false; pending=null; redraw(); }
        else exit();
    });
    root.addEventListener('input', ({target})=>{
        if (target.type === 'search') { state.q=target.value; state.limit=25; state.selected.clear(); refresh(); }
    });
    root.addEventListener('change', async ({target})=>{
        if (target.dataset.filter) { state[target.dataset.filter]=target.value; state.selected.clear(); state.limit=25; refresh(); }
        if (target.dataset.pick) {
            if (target.checked) state.selected.add(target.dataset.pick);
            else state.selected.delete(target.dataset.pick);
            refresh();
        }
        if (target.type === 'file' && !target.hasAttribute('data-photo') && target.files[0]) {
            pending=null;
            try {
                const f=target.files[0];
                if (f.size > MAX_IMPORT_BYTES) throw new Error('Archivo demasiado grande.');
                pending=previewLibrary(await f.text(), db.catalogs);
            } catch (e) { ui.toast(e.message); }
            await redraw();
        }
    });
    root.addEventListener('click', async event=>{
        const target = event.target.closest('[data-lib]');
        if (!target) return;
        const {lib:action,id} = target.dataset;
        if (!state.edit && !state.id && !state.exchange) state.scroll=window.scrollY;
        try {
            if (action === 'more') { state.limit+=25; return refresh(); }
            if (action === 'tab') state={ ...empty(), type:id, session:state.session };
            else if (action === 'new' || action === 'edit') { state.edit=true; state.id=id; }
            else if (action === 'detail') state.id=id;
            else if (action === 'variant') state={ ...empty(), type:'variants', id, session:state.session };
            else if (action === 'cancel') { state.id=''; state.edit=false; state.exchange=false; pending=null; }
            else if (action === 'exchange') state.exchange=true;
            else if (action === 'history') return (await import('./actions.js')).actions.openExerciseHistory(id);
            else if (action === 'use') {
                const {activeWeekId,activeSessionId}=getState();
                return (await import('./logic.js')).logic.openAddExerciseForm(activeWeekId,activeSessionId,{canonical_exercise_id:current.exercise || id,machine_key:current.machine});
            } else if (action === 'json') return await utils.download(exportLibrary(db.catalogs),'biblioteca.json');
            else if (action === 'csv') return await utils.downloadCSV(catalogCSV(db.catalogs),'biblioteca.csv');
            else if (action === 'compact') return await utils.download(compactCatalog(db,id || value('gym')),'catalogo-plan.json');
            else if (action === 'copy' || action === 'copyId') {
                await navigator.clipboard.writeText(id || JSON.stringify(compactCatalog(db,value('gym'))));
                return ui.toast('Copiado');
            } else {
                const c = action === 'apply' ? pending.catalogs : draftCatalog(db.catalogs);
                const lib = c.library;
                const pref = key => lib.prefs[keyOf(type,key)] ||= {};
                if (action === 'save') {
                    const name=value('name');
                    if (type !== 'variants' && !norm(name)) throw new Error('Introduce un nombre.');
                    if (type === 'gyms') {
                        const gymId=id || 'gym_'+norm(name).slice(0,60);
                        if (!id && lib.gyms[gymId]) throw new Error('El gimnasio ya existe.');
                        lib.gyms[gymId]={id:gymId,name,machines:[...root.querySelectorAll('[name="material"]:checked')].map(e=>e.value)};
                    } else if (type === 'variants') {
                        const exercise=value('exercise'), machine=value('machine');
                        if (!exercise) throw new Error('Selecciona el ejercicio.');
                        const variant=variantId(exercise,machine);
                        lib.variants[variant]={id:variant,exercise,machine};
                    } else {
                        const data={name,group:value('group'),pattern:value('pattern'),brand:value('brand'),model:value('model'),aliases:value('aliases').split(',').map(a=>a.trim()).filter(Boolean)};
                        if (name !== current?.name && rows[type].some(r=>r.id!==id && r.terms.includes(norm(name)))) throw new Error('Ya existe una ficha con ese nombre.');
                        const key=id || addEntry(c,type,data).entry.id;
                        if (type==='machines') {
                            const step=utils.parseDecimal(value('stepKg'));
                            if (value('stepKg') && !(step>0 && step<=500)) throw new Error('Revisa el incremento en kg');
                            Object.assign(data,{stepKg:step?String(step):'',seat:value('seat'),backrest:value('backrest'),grip:value('grip'),equivalent:value('equivalent')});
                        }
                        Object.assign(pref(key),data);
                    }
                    state.q=''; state.status='';
                } else if (action === 'resetEntry') {
                    if (!await ui.confirm({title:'Restablecer ficha',message:'Se eliminarán los cambios de nombre, clasificación y alias personales. Se conservarán el historial y los favoritos.',confirmText:'Restablecer'})) return;
                    for (const field of ['name','group','pattern','brand','model','aliases','seat','backrest','grip','stepKg','equivalent']) delete pref(id)[field];
                } else if (action === 'favorite') pref(id).favorite=!pref(id).favorite;
                else if (action === 'archive') pref(id).archived=!pref(id).archived;
                else if (action === 'bulk') for (const key of state.selected) pref(key).archived=state.status!=='archived';
                else if (action === 'classify') {
                    if (!value('bulkGroup')) throw new Error('Indica el grupo.');
                    for (const key of state.selected) pref(key).group=value('bulkGroup');
                } else if (action === 'addGym') {
                    const gym=lib.gyms[value('gym')];
                    if (!gym) throw new Error('Elige el gimnasio.');
                    gym.machines=[...new Set([...gym.machines,...state.selected])];
                } else if (action === 'link') {
                    const dest=value('destination');
                    if (!dest || Object.values(lib.links).includes(id)) throw new Error('Elige un destino sin equivalencias encadenadas.');
                    const other=rows.variants.find(r=>r.id===dest);
                    if (lib.goals[id] && lib.goals[dest]) throw new Error('Hay dos metas. Quita una antes de agrupar.');
                    const seasons = Object.values(db.seasons || {}).filter(s=>s.priority_exercise_keys?.some(k=>k===id || k===dest));
                    const goals = [id,dest].filter(key=>lib.goals[key]).length;
                    if (!await ui.confirm({title:'Agrupar historiales',message:`${current.name} · ${id} (${current.count} sesiones) → ${other.name} · ${dest} (${other.count} sesiones). Se recalcularán récords y estadísticas. Temporadas afectadas: ${seasons.length}. Metas: ${goals}. Puedes separarlos después.`,confirmText:'Agrupar'})) return;
                    lib.links[id]=dest;
                } else if (action === 'unlink') delete lib.links[id];
                else if (action !== 'apply') return;
                if (action === 'link') await backup.auto();
                checkLimits(c);
                const beforeImport=action==='apply' ? await checkpoint() : null;
                const next={ ...db,catalogs:draftCatalog(c) };
                if (!utils.flushSave() || !utils.save(next,backup.auto,true)) throw new Error('No se pudo guardar la biblioteca.');
                setDb(next);
                if (beforeImport) recordImport(beforeImport);
                if (action !== 'favorite') { state.id=''; state.edit=false; state.exchange=false; state.selected.clear(); pending=null; }
                ui.toast('Biblioteca guardada');
            }
            await redraw();
        } catch (error) { ui.toast(error.message); }
    });
}

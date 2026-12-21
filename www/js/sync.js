import { getDb, setDb, getState } from './data.js';
import { backup } from './backup.js';
import { utils } from './utils.js';
import { validate } from './validate.js';
import { cleanLibrary, checkLimits, draftCatalog, clone } from './library.js';
import { dashboard } from './progress.js';
import { scheduling } from './scheduling.js';
import { restTimer } from './restTimer.js';

const tools=()=>globalThis.window?.Capacitor?.Plugins?.TrainingTools;
const esc=utils.esc;
const enabled='sync15enabled', status='sync15status', last='sync15last';
let busy=false;
let pending=[];
const same=(a,b)=>JSON.stringify(a,stripDates)===JSON.stringify(b,stripDates);
const stripDates=(k,v)=>['modified_at','generated_at','created_at'].includes(k)?undefined:v;

// Only a change against a previously seen peer record can replace an unchanged local record.
export function reconcile(local,incoming,base={},choices={}) {
    const next=clone(local);
    next.catalogs=draftCatalog(next.catalogs);
    next.seasons ||= {};
    const conflicts=[];
    let changed=false;
    const apply=(path,old,value,seen,set)=>{
        if (same(old,value) || same(value,seen)) return;
        const key=JSON.stringify(path);
        if (choices[key]==='local') return;
        if (!same(old,seen) && choices[key]!=='peer') {
            conflicts.push({key,path,old,value});
            return;
        }
        changed=true;
        set(clone(value));
    };
    const merge=(path,collection,remote,seen)=>{
        for (const [id,value] of Object.entries(remote || {})) {
            if (Object.hasOwn(Object.prototype,id)) throw new Error('Clave no admitida');
            apply([...path,id],collection[id],value,seen?.[id],v=>{collection[id]=v;});
        }
    };
    merge(['Temporada'],next.seasons,incoming.seasons,base.seasons);
    for (const type of ['machines','exercises']) merge([type],next.catalogs[type],incoming.catalogs?.[type],base.catalogs?.[type]);
    for (const field of Object.keys(next.catalogs.library)) {
        merge(['Biblioteca',field],next.catalogs.library[field],incoming.catalogs?.library?.[field],base.catalogs?.library?.[field]);
    }
    for (const [id,w] of Object.entries(incoming.weeks || {})) {
        if (Object.hasOwn(Object.prototype,id)) throw new Error('Semana no válida');
        const prev=base.weeks?.[id];
        const mine=next.weeks[id];
        if (!mine) {
            apply(['Semana',id],undefined,w,prev,v=>{next.weeks[id]=v;});
            continue;
        }
        apply(['Semana',id],mine.week,w.week,prev?.week,v=>{mine.week=v;});
        for (const s of w.sessions) {
            const index=mine.sessions.findIndex(x=>x.session_id===s.session_id);
            const before=prev?.sessions.find(x=>x.session_id===s.session_id);
            apply(['Sesión',id,s.session_id],mine.sessions[index],s,before,v=>{
                if (index<0) mine.sessions.push(v); else mine.sessions[index]=v;
            });
        }
        if (mine.sessions.length>50) throw new Error('La semana supera las 50 sesiones');
    }
    checkLimits(next.catalogs);
    next.catalogs.library=cleanLibrary(next.catalogs.library);
    if (Object.values(next.seasons).filter(s=>!s.end_date).length>1) throw new Error('Cierra una temporada activa antes de sincronizar');
    return {next,changed,conflicts};
}

function baseline(value) {
    return new Promise((resolve,reject)=>{
        const request=window.indexedDB.open('strengthPeer15',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('states');
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{
            const db=request.result;
            const tx=db.transaction('states',value===undefined?'readonly':'readwrite');
            const table=tx.objectStore('states');
            const op=value===undefined?table.get('peer'):value===null?table.delete('peer'):table.put(value,'peer');
            tx.oncomplete=()=>resolve(op.result);
            tx.onabort=()=>reject(tx.error);
            db.close();
        };
    });
}

export async function parseRemote(data,previous) {
    const raw=JSON.parse(data);
    if (raw?.format!=='strength-pair-v1' || raw.data?.schema_version!==4 || !raw.data.weeks || !raw.source) throw new Error('Selecciona el archivo Strength-Sync del otro móvil');
    if (typeof raw.source!=='string' || !Number.isSafeInteger(raw.revision) || raw.revision<1) throw new Error('Revisión no válida');
    if (previous && previous.source!==raw.source) throw new Error('El archivo ha cambiado de origen. Vuelve a vincularlo.');
    if (previous && previous.revision>raw.revision) throw new Error('Drive todavía muestra una versión anterior. Vuelve a intentarlo.');
    if (raw.source===localStorage.getItem('sync15id')) throw new Error('Selecciona el archivo del otro dispositivo');
    if (!Object.keys(raw.data.weeks).length) throw new Error('El otro dispositivo todavía no tiene planes');
    checkLimits(raw.data.catalogs || {});
    const clean=await validate.backupJSON(JSON.stringify(raw.data));
    if (clean.skipped_weeks || validate.takeImportAdjustments().length || Object.keys(clean.weeks).length!==Object.keys(raw.data.weeks).length) throw new Error('El archivo necesita revisión manual');
    for (const w of Object.values(clean.weeks)) {
        if (new Set(w.sessions.map(s=>s.session_id)).size!==w.sessions.length) throw new Error('Sesiones duplicadas. Revisa el archivo.');
    }
    if (previous && previous.revision===raw.revision && !same(clean,previous.data)) throw new Error('Revisión incoherente. Revisa el archivo.');
    return {source:raw.source,revision:raw.revision,data:clean};
}

export async function syncNow(ui,choices={}) {
    const plugin=tools();
    if (!plugin || !localStorage.getItem(enabled) || busy) return;
    busy=true;
    try {
        const access=await plugin.status();
        if (!access.own) throw new Error('Vuelve a crear el archivo de este dispositivo');
        let remote,base;
        if (access.peer) {
            base=await baseline();
            remote=await parseRemote((await plugin.readPeer()).data,base);
            const fresh=JSON.stringify([getDb(),remote]);
            if (pending.length && pending[0].revision!==fresh) choices={};
            const {next,changed,conflicts}=reconcile(getDb(),remote.data,base?.data,choices);
            pending=conflicts;
            if (conflicts.length) {
                pending[0].revision=fresh;
                throw new Error('Hay diferencias. Revisa las versiones en Backups.');
            }
            if (changed) {
                const state=getState();
                if (state.setModal || (state.modal && state.modal!=='backups') || !['home','summary'].includes(state.view) && state.modal!=='backups') throw new Error('Vuelve a Inicio y sincroniza desde Backups');
                if (!utils.flushSave() || !await backup.auto({sync:true,data:getDb(),reason:'Antes de sincronizar'})) throw new Error('Falta espacio para la copia previa');
                if (fresh!==JSON.stringify([getDb(),remote])) throw new Error('Hay cambios locales nuevos. Reintenta.');
                if (!utils.save(next,null,true)) throw new Error('Falta espacio en el dispositivo');
                setDb(next);
            }
            await baseline(remote);
        }
        const data=getDb();
        if (!Object.keys(data.weeks).length) throw new Error('Crea o recibe un plan antes de enviar');
        if (!utils.flushSave()) throw new Error('Cambios pendientes de guardado local');
        const revision=data.modified_at;
        const number=Number(localStorage.getItem('sync15sequence') || 0)+1;
        localStorage.setItem('sync15sequence',String(number));
        await plugin.publish({data:JSON.stringify({format:'strength-pair-v1',revision:number,source:localStorage.getItem('sync15id'),data})});
        localStorage.setItem(last,new Date().toLocaleString('es-ES'));
        localStorage.setItem('sync15rev',revision || '');
        localStorage.setItem(status,access.peer?'Intercambio realizado con el proveedor':'Archivo local actualizado en el proveedor');
    } catch(e) {
        localStorage.setItem(status,'Pendiente · '+e.message);
        ui.toast(e.message);
    } finally {
        busy=false;
        if ((['home','summary'].includes(getState().view) && !getState().modal) || getState().modal==='backups') {
            ui._lastRenderKey=null;
            await ui.render();
        }
    }
}

export const hasTrainingTools=()=>!!tools();
export function syncHtml(expanded=false) {
    if (!tools()) return '';
    const on=!!localStorage.getItem(enabled);
    const button=(cmd,title)=>`<button class="secondary w-full mb-s" data-action="sync15" data-cmd="${cmd}">${title}</button>`;
    return `<details class="library card" ${expanded || pending.length?'open':''}><summary>Drive · sincronización opcional</summary>
    <p>Usa una carpeta privada en Drive. Cada móvil escribe su propio archivo y lee el del otro al abrir y al finalizar sesiones. Incluye entrenamientos, notas, metas y biblioteca. Excluye fotos y perfil deportivo.</p>
    <p>Primero crea un archivo distinto en cada móvil. Después vincula el del otro en ambos dispositivos. Si el segundo está vacío, recibe el plan del primero antes de vincular la vuelta.</p>
    <p>Los archivos son legibles por quien tenga acceso a la carpeta. La subida depende del proveedor. Los borrados no se propagan.</p>
    ${!on?button('own','Crear mi archivo y activar'):`
    <p>${esc(localStorage.getItem(status))} · ${esc(localStorage.getItem(last) || 'Sin intercambios')}</p>
    ${localStorage.getItem('sync15rev')!==getDb().modified_at?'<p>Cambios locales pendientes</p>':''}
    ${button('peer','Vincular archivo del otro móvil')}
    ${pending.map((r,i)=>`<details><summary>${esc(r.path.join(' · '))}</summary>
        <label>En este móvil<textarea readonly rows="5">${esc(JSON.stringify(r.old,null,2)||'Eliminada')}</textarea></label>
        <label>En el otro<textarea readonly rows="5">${esc(JSON.stringify(r.value,null,2))}</textarea></label>
        <select aria-label="Versión a conservar" data-choice15="${i}"><option value="">Elegir versión</option><option value="local">Este móvil</option><option value="peer">El otro móvil</option></select></details>`).join('')}
    ${button('now',pending.length?'Aplicar decisiones y sincronizar':'Sincronizar ahora')}
    ${button('disconnect','Desconectar y conservar archivos')}`}</details>`;
}

export async function syncAction(cmd,ui) {
    if (busy) return ui.toast('Sincronización en curso');
    const plugin=tools();
    try {
        if (cmd==='alerts') {
            if (localStorage.getItem('alerts15')) {localStorage.removeItem('alerts15');await plugin.timer({end:0});}
            else {
                await plugin.enableAlerts();
                localStorage.setItem('alerts15','1');
                const timer=restTimer.get();
                if (timer.running && !timer.paused) await plugin.timer({end:timer.endsAt});
            }
        } else if (cmd==='disconnect') {
            localStorage.removeItem(enabled);
            await plugin.disconnect();
            pending=[];
            for (const k of [last,status,'sync15rev','sync15id']) localStorage.removeItem(k);
            await baseline(null);
        } else {
            const choices={};
            if (cmd==='own' || cmd==='peer') {
                await plugin.connect({peer:cmd==='peer'});
                pending=[];
                await baseline(null);
                if (cmd==='own') {
                    localStorage.setItem('sync15id',utils.uuid());
                    localStorage.setItem(enabled,'1');
                }
            } else for (const [i,r] of pending.entries()) {
                const choice=ui.app.querySelector('[data-choice15="'+i+'"]')?.value;
                if (!choice) return ui.toast('Elige qué versión conservar en cada diferencia');
                choices[r.key]=choice;
            }
            return await syncNow(ui,choices);
        }
        ui._lastRenderKey=null;
        await ui.render();
    } catch(e) {ui.toast(e.message);}
}

export function updateWidget(db) {
    const plugin=tools();
    if (!plugin) return;
    const date=scheduling.today();
    const title=dashboard(db,date).next?.session?.title || 'Ver mis planes';
    plugin.widget({date,title}).catch(()=>{});
}
export function initTools(ui) {
    const plugin=tools();
    if (!plugin) return;
    let lastEnd=0;
    const update=timer=>{
        const end=timer.running && !timer.paused?timer.endsAt:0;
        if (end===lastEnd) return;
        lastEnd=end;
        if (!localStorage.getItem('alerts15')) return;
        plugin.timer({end}).catch(()=>ui.toast('No se pudo mostrar el descanso'));
    };
    restTimer.subscribe(update);
    update(restTimer.get());
    updateWidget(getDb());
    window.addEventListener('online',()=>{if (getState().view==='home' && !getState().modal) syncNow(ui);});
    syncNow(ui);
}

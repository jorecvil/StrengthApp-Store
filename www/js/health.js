import { getState, getDb } from './data.js';
import { utils } from './utils.js';

const plugin=()=>globalThis.window?.Capacitor?.Plugins?.StrengthHealth;
const preference='health16:auto';
const automatic=()=>localStorage.getItem(preference)==='yes';
let lastState='';
let running=false;
export function exerciseRecord(db,weekId,sessionId) {
    const s=db.weeks?.[weekId]?.sessions?.find(x=>x.session_id===sessionId);
    const c=s?.session_completion;
    const start=Date.parse(c?.started_at),end=Date.parse(c?.completed_at);
    if (c?.status!=='completed' || !(start>0 && end>start && end<=Date.now())) return null;
    if (!s.exercises?.some(e=>e.execution?.sets?.some(set=>set.reps>0))) return null;
    return {id:JSON.stringify([weekId,sessionId]),start,end};
}

const current=()=>exerciseRecord(getDb(),getState().activeWeekId,getState().activeSessionId);
const messages={
    unavailable:'Health Connect no está disponible en este dispositivo.',
    install:'Instala o actualiza Health Connect desde Google Play.',
    denied:'Sin permiso de escritura. Puedes concederlo en Health Connect.',
    ready:'Permiso de escritura concedido.',
    saved:'Sesión enviada a Health Connect.'
};
const button=(cmd,label)=>`<button type="button" class="secondary w-full mt-s" data-action="health16" data-cmd="${cmd}">${label}</button>`;
export function healthSettings() {
    if (!plugin()) return '';
    return `<section class="card library"><h3>Health Connect</h3>
        <p>Guarda en este Android la actividad de fuerza con sus horas de inicio y fin. No leemos datos de salud ni enviamos notas, cargas o fotos.</p>
        <p aria-live="polite" data-health16>${utils.esc(messages[lastState] || 'Puedes enviar una sesión desde su resumen.')}</p>
        ${automatic()?button('pause','Desactivar envío automático'):button('auto','Activar envío de próximas sesiones')}
        ${button('manage',lastState==='install'?'Instalar o actualizar':'Abrir Health Connect')}
        ${button('disconnect','Retirar permiso de escritura')}
        <small>Desconectar conserva los registros anteriores. Puedes borrarlos en Health Connect.</small></section>`;
}
export function healthSummary() {
    if (!plugin()) return '';
    const record=current();
    if (!record) return '<p class="card">Health Connect requiere una serie realizada y horas válidas de inicio y fin.</p>';
    const sent=localStorage.getItem('health16:'+record.id)===String(record.end);
    return `<section class="card"><h3>Health Connect</h3>
        <p>Fuerza · ${new Date(record.start).toLocaleString('es-ES')} · ${Math.max(1,Math.round((record.end-record.start)/60000))} min</p>
        <p data-health16 aria-live="polite">${sent?'Enviada desde este dispositivo.':'Solo se guardan el tipo de actividad, el inicio y el fin.'}</p>
        ${button('send',sent?'Volver a enviar sin duplicar':'Enviar esta sesión')}
        ${button('manage','Abrir Health Connect')}</section>`;
}

export async function healthAction(cmd,ui) {
    const api=plugin();
    if (!api || running || (cmd==='finish' && !automatic())) return;
    const record=current();
    running=true;
    const say=message=>{
        const output=ui.app?.querySelector?.('[data-health16]');
        if(output) output.textContent=message;
        ui.toast(message);
    };
    try {
        if (cmd==='manage') return await api.manage();
        if (cmd==='pause' || cmd==='disconnect') {
            localStorage.removeItem(preference);
            lastState='';
            if (cmd==='disconnect') lastState=(await api.disconnect()).state;
            ui.toast('Envío automático desactivado');
        } else {
            if (cmd!=='auto' && !record) return say('La sesión no tiene datos suficientes para exportar.');
            const result=cmd==='finish'?await api.status():await api.connect();
            lastState=result.state;
            if (lastState!=='ready') {
                localStorage.removeItem(preference);
                say(messages[lastState]);
                return;
            }
            if (cmd==='auto') {
                localStorage.setItem(preference,'yes');
                ui.toast('Se enviarán las próximas sesiones que finalices aquí.');
            } else {
                const {state}=await api.exportSession(record);
                if (state==='saved') localStorage.setItem('health16:'+record.id,String(record.end));
                if (state==='denied') localStorage.removeItem(preference);
                say(messages[state] || 'Sesión pendiente de envío');
            }
        }
    } catch (e) {
        say(e.message || 'No se pudo completar la operación. Tus datos locales se conservan.');
    } finally {
        running=false;
        if (getState().view==='settings' || getState().view==='summary' || getState().view==='home') {
            ui._lastRenderKey=null;
            await ui.render();
        }
    }
}

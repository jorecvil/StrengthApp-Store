import { utils } from './utils.js';
import { backup } from './backup.js';
import { getDb } from './data.js';
import { validate } from './validate.js';
import { MAX_IMPORT_BYTES } from './config.js';

const undoKey='undoImport14';
const periodKey='schedule14';
export function counts(db) {
    const weeks=Object.values(db?.weeks || {});
    const sessions=weeks.flatMap(w=>w.sessions || []);
    const sets=sessions.flatMap(s=>s.exercises || []).reduce((n,e)=>n+(e.execution?.sets || []).filter(r=>r.reps>0).length,0);
    return {weeks:weeks.length,sessions:sessions.length,sets};
}
const describe=db=>{
    const n=counts(db);
    return n.weeks+' semanas · '+n.sessions+' sesiones · '+n.sets+' series';
};

export async function checkpoint() {
    if (!utils.flushSave()) throw new Error('Almacenamiento no disponible. No se pudieron guardar los cambios pendientes.');
    const ts=await backup.auto({sync:true,data:getDb(),reason:'Antes de importar'});
    if (!ts || !backup.get(ts)) throw new Error('Sin almacenamiento para una copia previa. Importación cancelada.');
    return ts;
}

export function recordImport(ts) {
    try { localStorage.setItem(undoKey,ts); }
    catch { localStorage.removeItem(undoKey); }
}

export async function periodic() {
    const days=Number(localStorage.getItem(periodKey));
    if (![1,7].includes(days)) return;
    const db=getDb();
    const last=localStorage.getItem('periodicDate14');
    if ((last && Date.now()-Date.parse(last)<days*86400000) || (db.modified_at && db.modified_at===localStorage.getItem('periodicRev14'))) return;
    const ts=await backup.auto({data:db,reason:days===1?'Diaria':'Semanal'});
    if (!ts) throw new Error('Sin espacio para la copia programada');
    if (ts) {
        localStorage.setItem('periodicDate14',ts);
        localStorage.setItem('periodicRev14',db.modified_at || '');
    }
}

export function recoveryHtml() {
    const ts=localStorage.getItem(undoKey);
    const native=globalThis.window?.Capacitor?.Plugins?.BackupDocuments;
    return `<section class="library card">
        <h3>Copia completa</h3><p>${describe(getDb())}</p>
        <p>Incluye notas, metas y biblioteca. Las fotos y los ajustes del dispositivo quedan fuera.</p>
        <button type="button" class="primary w-full" data-action="savePortable">${native?'Guardar en Drive o en el dispositivo':'Descargar copia JSON'}</button>
        <p>En Android elige Drive si aparece en el selector de archivos. Comprueba que se haya subido antes de cambiar de móvil.</p>
        <button type="button" class="secondary w-full" data-action="pickPortable">Restaurar desde archivo</button>
        <label>Copia local al abrir la app si hay cambios<select data-change-action="scheduleBackup">
        ${[['0','Sin programación'],['1','Diaria'],['7','Semanal']].map(([value,label])=>`<option value="${value}" ${localStorage.getItem(periodKey)===value?'selected':''}>${label}</option>`).join('')}</select></label>
        ${ts && backup.get(ts)?'<button class="secondary w-full" data-action="undoImport">Deshacer última importación</button>':''}
    </section>`;
}
export function backupDetails(ts) {
    const data=backup.get(ts);
    return data ? utils.esc((data.backup_reason || 'Automática')+' · '+describe(data)) : 'Copia ilegible';
}
export async function savePortable(ui) {
    try {
        if (!utils.flushSave()) throw new Error('No se han guardado todos los cambios.');
        if (!Object.keys(getDb().weeks).length) throw new Error('Crea una semana antes de exportar una copia completa. Puedes exportar la biblioteca por separado.');
        const payload={backup_meta:{created_at:utils.isoNow(),version:4},data:getDb()};
        const data=JSON.stringify(payload);
        if (new Blob([data]).size>MAX_IMPORT_BYTES*2) throw new Error('La copia supera el límite de restauración de 10 MB.');
        const checked=await validate.backupJSON(data);
        if (checked.skipped_weeks || describe(checked)!==describe(payload.data)) throw new Error('La copia no supera la validación. Revisa los datos.');
        const provider=window.Capacitor?.Plugins?.BackupDocuments;
        if (!provider) return await utils.download(JSON.parse(data),'strength-'+utils.isoNow().slice(0,10)+'.json');
        await provider.save({data});
        ui.toast('Copia escrita en el destino elegido');
    } catch (e) {ui.toast(e.message);}
}
export async function undoImport(ui,actions) {
    const ts=localStorage.getItem(undoKey);
    const before=backup.get(ts);
    if (!before) return ui.toast('La copia previa ya no está disponible');
    const now=getDb();
    const changes=Object.keys({...before.weeks,...now.weeks}).filter(id=>JSON.stringify(before.weeks[id])!==JSON.stringify(now.weeks[id]));
    const message=`Ahora · ${describe(now)}\nAntes · ${describe(before)}\nSemanas distintas · ${changes.join(', ') || 'ninguna'}\n${JSON.stringify(before.catalogs)!==JSON.stringify(now.catalogs)?'También cambia la biblioteca. ':''}Se restaurará toda la copia de ${utils.formatDate(ts)}. Se perderán los cambios posteriores. Guardaremos el estado actual en otra copia antes de continuar.`;
    if (!await ui.confirm({title:'Volver al estado previo a importar',message,confirmText:'Restaurar copia',danger:true})) return;
    if (await backup.restore(ts,actions,ui.toast)) localStorage.removeItem(undoKey);
}

import { utils } from './utils.js';
import { restTimer } from './restTimer.js';
import { healthSettings } from './health.js';
import { hasTrainingTools } from './sync.js';

const esc=utils.esc;
const read=key=>localStorage.getItem(key);
const titles={rest:'Descanso',training:'Entrenamiento',appearance:'Apariencia',health:'Health Connect'};
const duration=()=>Number(read('rest14') ?? 90);
const restLabel=()=>!restTimer.enabled()?'Desactivado':duration()===0?'Solo tiempos por ejercicio':duration()+' s';
const detailed=()=>read('exerciseLayout')==='detailed';

function row(title,subtitle,action,page='') {
    return `<button type="button" class="pref-row" data-action="${action}" data-page="${page}">
        <span><strong>${title}</strong><small>${esc(subtitle)}</small></span><span aria-hidden="true">›</span>
    </button>`;
}

function toggle(label,on,action,attrs='') {
    return `<button type="button" role="switch" aria-checked="${on}" class="pref-switch" data-action="${action}" ${attrs}>
        <span>${label}</span><span class="pref-track" aria-hidden="true"></span>
    </button>`;
}

function menu() {
    const link=(page,desc)=>row(titles[page],desc,'openSettings',page);
    return `<div class="settings-grid pref-menu">
        <h2>Preferencias</h2>
        <section>
        ${link('rest',restLabel())}
        ${link('training',(detailed()?'Lista detallada':'Lista compacta')+' y vibración')}
        ${link('appearance',document.body.className==='dark'?'Tema oscuro':'Tema claro')}
        </section>
        <h2>Datos y conexiones</h2>
        <section>
        ${row('Biblioteca','Ejercicios, máquinas y gimnasios','library')}
        ${row('Importar plan','Archivo o texto JSON','openImport')}
        ${row('Copias de seguridad','Guardar, exportar y restaurar','openBackups')}
        ${hasTrainingTools()?row('Google Drive','Sincronización entre dispositivos','openDrive'):''}
        ${healthSettings()?link('health','Enviar entrenamientos y gestionar permisos'):''}
        </section>
        <h2>Información</h2>
        <section>${row('Ayuda','Guía de uso de Strength Tracker','openHelp')}</section>
    </div>`;
}

const restHint=on=>on?'La cuenta atrás empieza al registrar una serie nueva.':'El contador está apagado para todos los ejercicios. Los tiempos se conservan.';

export function toggleRest(target) {
    restTimer.setEnabled(!restTimer.enabled());
    const on=restTimer.enabled();
    target.setAttribute('aria-checked',String(on));
    target.parentElement.querySelector('[data-rest-hint]').textContent=restHint(on);
}

function restPage() {
    const on=restTimer.enabled();
    return `<section class="card">
        ${toggle('Contador de descanso',on,'toggleRest')}
        <p class="pref-help" data-rest-hint>${restHint(on)}</p>
        </section>
        <section class="card">
        <label for="pref-seconds"><strong>Duración general en segundos</strong></label>
        <div class="pref-duration">
        <input id="pref-seconds" type="number" min="0" max="600" step="1" inputmode="numeric" value="${esc(duration())}" aria-describedby="pref-duration-hint">
        <button type="button" class="primary" data-action="saveRestDuration">Guardar</button>
        </div>
        <p id="pref-duration-hint" class="pref-help">Elige entre 10 y 600 segundos. Usa 0 para contar solo los descansos configurados por ejercicio.</p>
        <p class="pref-help">El tiempo específico de cada ejercicio tiene prioridad. Puedes cambiarlo en Equipo y descanso.</p>
        </section>
        ${hasTrainingTools()?`<section class="card">${toggle('Cuenta atrás en notificaciones',!!read('alerts15'),'sync15','data-cmd="alerts"')}</section>`:''}`;
}

export function settingsHtml(page) {
    const title=Object.hasOwn(titles,page) ? titles[page] : '';
    let content;
    switch(page) {
        case 'rest': content=restPage(); break;
        case 'training':
            content=`<section class="card"><h3>Vista del ejercicio</h3>
                <div class="pref-layout">${['compact','detailed'].map(mode=>`<button class="${detailed()===(mode==='detailed')?'primary':'secondary'}" aria-pressed="${detailed()===(mode==='detailed')}" data-action="exerciseLayout" data-layout="${mode}">${mode==='compact'?'Compacta':'Detallada'}</button>`).join('')}</div>
                <p class="pref-help">${detailed()?'Edita los campos de cada serie en su fila.':'Consulta el plan, la serie anterior y lo hecho hoy en una tabla.'}</p></section>
                <section class="card">${toggle('Controles grandes',read('gym14')==='1','toggleLarge')}
                ${toggle('Vibración al guardar series y sesiones',utils.hapticsEnabled(),'toggleSaveVibration')}</section>`;
            break;
        case 'appearance': content=`<section class="card">${toggle('Tema oscuro',document.body.className==='dark','toggleTheme')}</section>`; break;
        case 'health': content=healthSettings(); break;
        default: content=menu();
    }
    return `<header>${title?`<button class="ghost" data-action="openSettings">← Ajustes</button><h3>${title}</h3>`:'<h1>Ajustes</h1>'}</header>
        <main class="container preferences">${content}</main>`;
}

export function saveRestDuration(ui) {
    const field=ui.app.querySelector('#pref-seconds');
    const seconds=field.valueAsNumber;
    if (!Number.isInteger(seconds) || (seconds!==0 && (seconds<10 || seconds>600))) {
        field.focus();
        return ui.toast('Usa 0 o entre 10 y 600 segundos');
    }
    localStorage.setItem('rest14',String(seconds));
    ui.toast('Duración guardada');
}

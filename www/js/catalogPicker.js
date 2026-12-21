import { photo } from './equipment.js';
import { normalizeCatalogKey as norm } from './exerciseCatalog.js';

export function filterChoices(items, query) {
    const words = norm(query).split('_');
    return items.filter(item => words.every(word => item.search.includes(word)));
}

// Keep the original select as the source of truth for existing form handlers.
export function catalogPicker(select, title, describe = () => ({})) {
    if (!select || typeof window === "undefined" || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;
    const items = Array.from(select.options, option => {
        const { photoId, detail = '', keywords = '', label = option.textContent } = describe(option.value);
        return { option, label, detail, photoId, search: norm([label, detail, keywords, option.value].join(' ')) };
    });
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'catalog-trigger';
    trigger.setAttribute('aria-haspopup','dialog');
    const sync = () => {
        const selected = items.find(item => item.option.selected);
        trigger.textContent = selected?.option.textContent || title;
        trigger.setAttribute('aria-label', title + ' · ' + trigger.textContent);
    };
    sync();
    select.hidden = true;
    select.classList.add('catalog-native');
    select.after(trigger);
    const label = select.closest('label');
    if (label && select.id) {
        trigger.id = select.id + '_picker';
        label.htmlFor = trigger.id;
    }
    select.addEventListener('change',sync);
    trigger.addEventListener('click', () => {
        const dialog = document.createElement('dialog');
        dialog.className = 'catalog-dialog';
        dialog.setAttribute('aria-label', title);
        dialog.innerHTML = `<div><strong></strong><button type="button" class="ghost" autofocus>Cerrar</button></div>
            <input type="search" placeholder="Buscar por nombre o código" aria-label="Buscar en la lista">
            <small role="status"></small><section></section>`;
        dialog.querySelector('strong').textContent = title;
        const search = dialog.querySelector('input');
        const results = dialog.querySelector('section');
        const render = () => {
            const matches = filterChoices(items,search.value);
            dialog.querySelector('small').textContent = matches.length ? matches.length + (matches.length === 1 ? ' opción' : ' opciones') : 'Sin coincidencias. Prueba otro nombre.';
            results.replaceChildren(...matches.map(({option,label,detail,photoId}) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.setAttribute('aria-pressed',String(option.selected));
                button.textContent = label;
                if (photoId && window.indexedDB) photo(photoId).then(src=>{
                    if (!src || !button.isConnected) return;
                    const img=document.createElement('img');
                    img.src=src;img.alt='';img.className='thumb15';button.prepend(img);
                }).catch(()=>{});
                if (detail) {
                    const info = document.createElement('small');
                    info.textContent = detail;
                    button.append(info);
                }
                button.addEventListener('click', () => {
                    dialog.close();
                    select.value = option.value;
                    select.dispatchEvent(new window.Event('change',{bubbles:true}));
                });
                return button;
            }));
            results.scrollTop = 0;
        };
        search.addEventListener('input',render);
        dialog.querySelector('button').addEventListener('click',()=>dialog.close());
        dialog.addEventListener('close',()=>dialog.remove(),{once:true});
        dialog.addEventListener('keydown',event=>event.stopPropagation());
        document.body.append(dialog);
        render();
        dialog.showModal();
    });
}

export function machineDetails(machines) {
    const byId = new Map(machines.map(row=>[row.id,row]));
    return id => {
        const row = byId.get(id);
        if (!row) return {};
        return { photoId:id,label:row.name, detail:[row.brand,row.model,row.stepKg && 'Paso '+row.stepKg+' kg',row.archived && 'Archivada',id].filter(Boolean).join(' · '), keywords:row.terms?.join(' ') };
    };
}

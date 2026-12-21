import { normalizeCatalogKey as norm } from './exerciseCatalog.js';
import { utils } from './utils.js';

export function suggestions(rows, reference) {
    const tokens=s=>norm(s).split('_').filter(t=>t.length>=3);
    const names=tokens(reference);
    if (!names.length) return [];
    return rows.map(r=>{
        const words=new Set(tokens([r.name,r.brand,r.model,...(r.aliases || [])].join(' ')));
        const score=names.filter(w=>words.has(w)).length;
        return {id:r.id,score};
    }).filter(r=>r.score).sort((a,b)=>b.score-a.score).slice(0,5).map(r=>r.id);
}

export function alternatives(rows,row,gymId) {
    const gym=rows.gyms.find(g=>g.id===gymId);
    if (!row.pattern) return [];
    return rows.variants.filter(v=>v.id!==row.id && !v.archived && !v.link && v.pattern===row.pattern &&
        (!gym || v.machine==='general' || gym.machines.includes(v.machine)) &&
        !rows.machines.some(m=>m.id===v.machine && m.archived));
}

export function bindAlternatives(root,rows,row) {
    const list=root.querySelector('[data-alternatives]');
    if (!list) return;
    const gym=root.querySelector('[name="alternativesGym"]');
    const render=()=>{
        list.innerHTML=alternatives(rows,row,gym.value).map(v=>`<button class="secondary w-full mb-s" data-lib="variant" data-id="${utils.esc(v.id)}">${utils.esc(v.name)}</button>`).join('') || '<p>Sin otras variantes disponibles.</p>';
    };
    gym.addEventListener('change',render);
    render();
}

// Photos are separate from all portable training data.
export function photo(id,value) {
    return new Promise((resolve,reject)=>{
        const request=window.indexedDB.open('strengthPhotos',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('equipment');
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{
            const db=request.result;
            const tx=db.transaction('equipment',value===undefined?'readonly':'readwrite');
            const store=tx.objectStore('equipment');
            const op=value===undefined?store.get(id):value===null?store.delete(id):store.put(value,id);
            tx.onabort=()=>reject(tx.error);
            tx.oncomplete=()=>resolve(op.result);
            db.close();
        };
    });
}

export function bindPhoto(root,id,ui) {
    const input=root.querySelector('[data-photo]');
    if (!input) return;
    const preview=root.querySelector('[data-preview]');
    const remove=root.querySelector('[data-remove-photo]');
    const show=data=>{
        preview.hidden=remove.hidden=!data;
        if (data) preview.src=data; else preview.removeAttribute('src');
    };
    const fail=()=>ui.toast('No se pudo acceder a la foto local');
    photo(id).then(show).catch(fail);
    input.addEventListener('change',async()=>{
        const file=input.files[0];
        if (!file) return;
        try {
            if (file.size>20*1024*1024 || !/^image\/(jpeg|webp|png)$/i.test(file.type)) return ui.toast('Elige JPG, PNG o WebP de hasta 20 MB');
            const bitmap=await window.createImageBitmap(file);
            const canvas=document.createElement('canvas');
            const scale=Math.min(1,900/Math.max(bitmap.width,bitmap.height));
            canvas.width=Math.max(1,Math.round(bitmap.width*scale));
            canvas.height=Math.max(1,Math.round(bitmap.height*scale));
            canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
            bitmap.close();
            const data=canvas.toDataURL('image/jpeg',0.78);
            await photo(id,data);
            show(data);
        } catch {fail();}
        finally {input.value='';}
    });
    remove.addEventListener('click',async()=>{
        try {await photo(id,null);show(null);} catch {fail();}
    });
}

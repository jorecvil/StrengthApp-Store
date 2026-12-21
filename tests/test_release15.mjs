import assert from 'node:assert/strict';
globalThis.localStorage={getItem(k){return this[k]??null;},setItem(k,v){this[k]=String(v);},removeItem(k){delete this[k];}};
const {reconcile,parseRemote}=await import('../www/js/sync.js');
const {activity}=await import('../www/js/activity.js');
const {validate}=await import('../www/js/validate.js');
const {draftCatalog,entries}=await import('../www/js/library.js');
const {setupText,quickHtml}=await import('../www/js/fastTraining.js');
const {logic}=await import('../www/js/logic.js');
const {weekResult}=await import('../www/js/weekResult.js');
const catalogs=draftCatalog();
catalogs.library.prefs['machines:bodyweight']={seat:'4',grip:'Neutro',stepKg:'2.5',backrest:'3',equivalent:'peso_corporal'};
const plan=validate.json(JSON.stringify({week_ref:{week_id:'w',week_number:2},sessions:['a','b'].map((session_id,i)=>({session_id,
    session_completion:{status:'completed',completed_at:i?'2026-12-11T12:00:00Z':'2026-12-16T12:00:00Z'},
    exercises:[{name:'Press',exercise_id:'press_pecho',canonical_exercise_id:'press_pecho',machine_id:'bodyweight',superset:'A',
        baseline:{set_plan:[{load:30,reps:8}]},execution:{sets:[{load:30,reps:8},{load:0,reps:4,is_extra:true,drop:true},{reps:null}]}}]}))}));
const db={weeks:{w:plan},catalogs,seasons:{},schema_version:4};
const a=activity(db,new Date(2026,11,20));
assert.equal(a.groups.get('pecho').now,2);
assert.equal(a.groups.get('pecho').previous,2);
assert.equal(a.today-a.groups.get('pecho').last,4);
assert.equal(a.month,2);
assert.equal(a.volume,480);
assert.equal(a.sets,4);
const remote=JSON.stringify({format:'strength-pair-v1',source:'tablet',revision:2,data:db});
const clean=await parseRemote(remote);
const machine=entries(clean.data.catalogs,'machines').find(m=>m.id==='bodyweight');
assert.match(setupText(machine),/Asiento 4/);
assert.equal(machine.equivalent,'peso_corporal');
assert.equal(clean.data.weeks.w.sessions[0].exercises[0].superset,'A');
const report=weekResult(clean.data,'w');
assert.equal(report.sessions[0].exercises[0].sets[1].actual.drop,true);
await assert.rejects(parseRemote(remote,{...clean,revision:3}),/anterior/);
await assert.rejects(parseRemote(remote,{...clean,source:'otro'}),/origen/);
await assert.rejects(parseRemote('{}'),/archivo/);
const empty={...db,weeks:{}};
assert.deepEqual(reconcile(empty,db).next.weeks,db.weeks);
assert.equal(reconcile(db,empty,db).changed,false);
assert.equal(reconcile(empty,db,db).changed,false);
const left=structuredClone(db),right=structuredClone(db);
const set=(d,i)=>d.weeks.w.sessions[i].exercises[0].execution.sets[0];
set(left,0).reps=9;
set(right,1).reps=11;
const merged=reconcile(left,right,db);
assert.equal(merged.conflicts.length,0);
assert.equal(set(merged.next,0).reps,9);
assert.equal(set(merged.next,1).reps,11);
assert.equal(reconcile(merged.next,right,right).changed,false);
set(right,0).reps=12;
const dispute=reconcile(left,right,db);
assert.equal(dispute.conflicts.length,1);
assert.equal(set(left,0).reps,9);
const key=dispute.conflicts[0].key;
assert.equal(set(reconcile(left,right,db,{[key]:'peer'}).next,0).reps,12);
assert.equal(set(reconcile(left,right,db,{[key]:'local'}).next,0).reps,9);
const session=structuredClone(plan.sessions[0]);
session.session_completion.status='in_progress';
const ex=session.exercises[0];
ex.execution.sets=[];
assert.match(quickHtml(db,session,ex,logic.getResolvedPlan(ex)),/Registrar serie 1/);
ex.original_variant='otra';
assert.doesNotMatch(quickHtml(db,session,ex,logic.getResolvedPlan(ex)),/Registrar serie 1/);
console.log('Mapa, preferencias, series, revisiones y conflictos de 1.5.0 OK');

// Simular el proveedor Android e IndexedDB para recorrer el flujo completo sin red.
const {getDb,setDb}=await import('../www/js/data.js');
const {syncNow}=await import('../www/js/sync.js');
const {utils}=await import('../www/js/utils.js');
const {ui}=await import('../www/js/ui.js');
ui.render=async()=>{};
const notices=[];
ui.toast=m=>notices.push(m);
let savedBase, sent, network=true;
const mockStore={
    get:()=>({result:savedBase}),
    put:v=>{savedBase=structuredClone(v);return {};},
    delete:()=>{savedBase=undefined;return {};}
};
globalThis.window={
    indexedDB:{open(){
        const request={result:{transaction(){
            const tx={objectStore:()=>mockStore};
            setTimeout(()=>tx.oncomplete(),0);
            return tx;
        },close(){}}};
        setTimeout(()=>request.onsuccess(),0);
        return request;
    }},
    Capacitor:{Plugins:{TrainingTools:{
        status:async()=>({own:true,peer:true}),
        readPeer:async()=>{if(!network)throw new Error('Sin conexión');return {data:remote};},
        publish:async({data})=>{sent=JSON.parse(data);}
    }}}
};
localStorage.setItem('sync15id','android');
localStorage.setItem('sync15enabled','1');
setDb(structuredClone(empty));
await syncNow(ui);
assert.equal(notices.length,0,notices.join(' '));
assert.equal(getDb().weeks.w.sessions.length,2);
assert.equal(sent.source,'android');
assert.equal(savedBase.revision,2);
const once=JSON.stringify(getDb());
await syncNow(ui);
assert.equal(JSON.stringify(getDb()),once);
network=false;
await syncNow(ui);
assert.equal(JSON.stringify(getDb()),once);
assert.match(localStorage.getItem('sync15status'),/Pendiente/);
utils.flushSave({final:true});

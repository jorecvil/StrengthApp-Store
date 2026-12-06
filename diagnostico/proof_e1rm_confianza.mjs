
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
globalThis.indexedDB = { open: () => ({ onerror:null, onsuccess:null }) };
globalThis.document = { documentElement: { style: {} }, body: { className: '' }, addEventListener: () => {}, createElement: () => ({ style:{}, setAttribute:()=>{}, append:()=>{} }) };

const { analytics } = await import('/home/jorecvil/proyectos/strength-app-store/www/js/analytics.js');
const mk = (reps, rir) => ({ load: 60, reps, rir, rir_is_open_ended: false });

console.log('=== classifyObservation (puerta de confianza) ===');
for (const reps of [5, 8, 9, 12, 15]) {
  const c = analytics.classifyObservation(mk(reps, 2), true);
  console.log(`  reps=${String(reps).padStart(2)} rir=2  ->  '${c}'${c==='high'?'  (CUENTA para e1RM)':'  (EXCLUIDA de e1RM/récords)'}`);
}
console.log('  rir=null  ->', analytics.classifyObservation({load:60,reps:15,rir:null,rir_is_open_ended:false}, true));
console.log('  rir abierto ->', analytics.classifyObservation({load:60,reps:15,rir:4,rir_is_open_ended:true}, true));

console.log('\n=== estimateAdjusted1RM (el valor SÍ existe) ===');
for (const reps of [8, 15]) console.log(`  60kg x ${reps} @RIR2 -> e1RM ajustado = ${analytics.estimateAdjusted1RM(60, reps, 2, false)} kg`);

console.log('\n=== Veredicto ===');
const c15 = analytics.classifyObservation(mk(15,2), true);
console.log(`  15 reps -> '${c15}': ${c15!=='high'?'NO entra en exposures; e1RM/récords/mensual/best salen SOLO de exposures (high) -> vacío':'entra'}`);
console.log('  => Usuario de series largas (>=9 reps) se queda SIN métricas de e1RM pese a tener datos.');

// Regenerable: node diagnostico/proof_e1rm_confianza.mjs  (no commiteado; diagnóstico Herrero 2026-12-06)

import {
    EXERCISE_ALIASES, listExerciseCatalog, listMachineCatalog, buildVariantKeyForExercise,
    createCustomExercise, createCustomMachine, normalizeCatalogKey as norm, resolveMachine
} from './exerciseCatalog.js';

export const kinds = ['exercises', 'machines', 'variants', 'gyms'];
export const clone = obj => JSON.parse(JSON.stringify(obj));
export const keyOf = (type, id) => type + ':' + id;
const safeId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(id) && !Object.hasOwn(Object.prototype, id);
const text = (value, max = 100) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const strings = values => Array.isArray(values) ? [...new Set(values.map(v => text(v)).filter(Boolean))] : [];
export function cleanLibrary(raw = {}) {
    const lib = { prefs: {}, gyms: {}, variants: {}, links: {}, goals: {} };
    for (const [key, p] of Object.entries(raw?.prefs || {})) {
        const [type, id] = key.split(':');
        if (!kinds.includes(type) || !safeId(id) || !p || key !== keyOf(type, id)) continue;
        lib.prefs[key] = { favorite: !!p.favorite, archived: !!p.archived, aliases: strings(p.aliases) };
        for (const field of ['name', 'group', 'pattern', 'brand', 'model','stepKg','seat','grip','backrest','equivalent']) {
            if (text(p[field])) lib.prefs[key][field] = text(p[field]);
        }
    }
    for (const [id, row] of Object.entries(raw?.gyms || {})) {
        if (safeId(id) && text(row?.name)) lib.gyms[id] = { id, name: text(row.name), machines: strings(row.machines).filter(safeId) };
    }
    for (const [id, row] of Object.entries(raw?.variants || {})) {
        if (safeId(id) && safeId(row?.exercise) && safeId(row?.machine)) lib.variants[id] = { id, exercise: row.exercise, machine: row.machine };
    }
    for (const [key, value] of Object.entries(raw?.links || {})) {
        if (safeId(key) && safeId(value) && key !== value) lib.links[key] = value;
    }
    for (const dest of Object.values(lib.links)) {
        if (lib.links[dest]) throw new Error('Las equivalencias no pueden encadenarse. Deshaz la anterior primero.');
    }
    for (const [id, g] of Object.entries(raw?.goals || {})) {
        if (safeId(id) && Number.isFinite(g?.load) && g.load > 0 && g.load <= 2000 && Number.isInteger(g.reps) && g.reps >= 1 && g.reps <= 200) {
            lib.goals[id] = { load: g.load, reps: g.reps };
        }
    }
    const goalIds = new Set();
    for (const key of Object.keys(lib.goals)) {
        const id = lib.links[key] || key;
        if (goalIds.has(id)) throw new Error('Las variantes tienen metas incompatibles. Conserva una sola antes de agrupar.');
        goalIds.add(id);
    }
    return lib;
}

export function mergeLibrary(local, incoming) {
    const a = cleanLibrary(local), b = cleanLibrary(incoming);
    for (const field of Object.keys(a)) a[field] = { ...b[field], ...a[field] };
    return cleanLibrary(a);
}

export function draftCatalog(catalogs) {
    const copy = clone(catalogs || {});
    copy.exercises ||= {};
    copy.machines ||= {};
    copy.library = cleanLibrary(copy.library);
    return copy;
}

export function checkLimits(catalogs) {
    if (Object.keys(catalogs.exercises || {}).length > 500 || Object.keys(catalogs.machines || {}).length > 200) {
        throw new Error('Se superarían los 500 ejercicios o las 200 máquinas personales. No se ha aplicado el cambio.');
    }
}

const aliases = new Map();
for (const [alias, id] of Object.entries(EXERCISE_ALIASES)) {
    if (!aliases.has(id)) aliases.set(id, []);
    aliases.get(id).push(alias);
}

export function entries(catalogs, type) {
    const lib = catalogs?.library;
    const rows = type === 'exercises' ? listExerciseCatalog(catalogs) : listMachineCatalog(catalogs);
    const names = new Map();
    for (const row of rows) {
        const name = lib?.prefs?.[keyOf(type, row.id)]?.name || row.name;
        names.set(name, (names.get(name) || 0) + 1);
    }
    return rows.map(row => {
        const pref = lib?.prefs?.[keyOf(type, row.id)];
        const name = pref?.name || row.name;
        const label = names.get(name) > 1 ? name + ' · ' + row.id : name;
        const terms = [row.id, row.name, row.equipment_csv, pref?.name, ...(pref?.aliases || [])];
        if (type === 'exercises') terms.push(...(aliases.get(row.id) || []));
        return { ...row, ...pref, label, terms: [...new Set(terms.map(norm).filter(Boolean))] };
    });
}

export function addEntry(catalogs, type, values) {
    const name = text(values.name);
    const duplicate = entries(catalogs, type).find(r => r.terms.includes(norm(name)));
    if (duplicate) return { entry: duplicate, created: false };
    const result = type === 'exercises' ? createCustomExercise(name, values.group, values.pattern, catalogs) : createCustomMachine(name, catalogs);
    checkLimits(catalogs);
    return result;
}

export function variantId(exercise, machine) {
    return machine === 'general' ? exercise : exercise + '-' + machine;
}

export function indexLibrary(db) {
    const c = db.catalogs, lib = cleanLibrary(c?.library);
    const rows = { exercises: entries(c, 'exercises'), machines: entries(c, 'machines'), gyms: Object.values(lib.gyms), variants: [] };
    const exercises = new Map(rows.exercises.map(r => [r.id, r]));
    const machines = new Map(rows.machines.map(r => [r.id, r]));
    const variants = new Map(Object.entries(lib.variants));
    const usage = new Map();
    const rawCatalog = { ...c, library: { ...lib, links: {} } };
    for (const [weekId, week] of Object.entries(db.weeks || {})) {
        for (const session of week.sessions || []) {
            for (const ex of session.exercises || []) {
                for (const set of ex.execution?.sets || []) {
                    if (!set.variant || !set.equipment_id || !(set.reps>0)) continue;
                    if (!variants.has(set.variant)) variants.set(set.variant,{id:set.variant,exercise:ex.canonical_exercise_id || set.variant.split('-')[0],machine:set.equipment_id,name:ex.name,equipment:set.equipment_name});
                    for (const key of [keyOf('variants',set.variant),keyOf('machines',set.equipment_id)]) {
                        if (!usage.has(key)) usage.set(key,{sessions:new Set(),last:''});
                        const use=usage.get(key);
                        use.sessions.add(JSON.stringify([weekId,session.session_id]));
                        const date=session.session_completion?.completed_at;
                        if (date && date>use.last) use.last=date;
                    }
                }
                const id = buildVariantKeyForExercise(ex, rawCatalog);
                const machine = resolveMachine(ex, c).key;
                const exercise = ex.canonical_exercise_id || (id.endsWith('-' + machine) ? id.slice(0, -machine.length - 1) : id);
                if (!variants.has(id)) variants.set(id, { id, exercise, machine, name: ex.name, equipment: ex.equipment_csv_name || ex.machine_name });
                for (const key of [keyOf('variants', id), keyOf('exercises', exercise), keyOf('machines', machine)]) {
                    if (!usage.has(key)) usage.set(key, { sessions: new Set(), last: '' });
                    const use = usage.get(key);
                    use.sessions.add(JSON.stringify([weekId, session.session_id]));
                    const date = session.session_completion?.completed_at;
                    if (date && date > use.last) use.last = date;
                }
            }
        }
    }
    for (const r of variants.values()) {
        const ex = exercises.get(r.exercise), machine = machines.get(r.machine);
        const equipment = machine?.label || machine?.name || (r.machine === 'general' ? 'Sin máquina' : r.equipment || r.machine);
        rows.variants.push({ ...r, name: (ex?.name || r.name || r.exercise) + ' · ' + equipment,
            group: ex?.group, pattern: ex?.pattern, custom: !!lib.variants[r.id], link: lib.links[r.id] });
    }
    for (const type of kinds) {
        rows[type] = rows[type].map(r => {
            const key = keyOf(type, r.id), use = usage.get(key);
            const row = { ...r, ...lib.prefs[key], count: use?.sessions.size || 0, last: use?.last || '' };
            row.search = [row.name, row.id, row.brand, row.model, row.group, row.pattern, ...(row.terms || [])].map(norm).join(' ');
            return row;
        }).sort((a,b) => Number(!!b.favorite) - Number(!!a.favorite) || b.last.localeCompare(a.last) || a.name.localeCompare(b.name, 'es'));
    }
    const signatures = new Map();
    for (const row of rows.variants) {
        const signature = norm(row.name);
        if (!signatures.has(signature)) signatures.set(signature, []);
        signatures.get(signature).push(row);
    }
    for (const row of rows.variants) {
        row.similar = signatures.get(norm(row.name)).filter(v => v.id !== row.id && !v.link).map(v => v.id);
    }
    return rows;
}

export function compactCatalog(db, gymId = '') {
    const rows = indexLibrary(db);
    const gym = rows.gyms.find(g => g.id === gymId);
    if (gymId && !gym) throw new Error('Selecciona un gimnasio disponible.');
    const machines = rows.machines.filter(m => !m.archived && (!gym || gym.machines.includes(m.id)));
    const allowed = new Set(['general', ...machines.map(m => m.id)]);
    const exercises = rows.exercises.filter(e => !e.archived);
    const movements = new Set(exercises.map(e => e.id));
    return {
        payload_type: 'training_catalog', schema_version: '1.0', gym: gym?.name || null,
        instructions: 'Usa solo estos movimientos y equipos. Combina ejercicio-máquina en exercise_id y conserva canonical_exercise_id. Sin máquina usa solo el ID del ejercicio.',
        exercises: exercises.map(({id,name,group,pattern}) => ({id,name,group,pattern})),
        machines: machines.map(({id,name,equipment_csv,brand,model}) => ({id,name,equipment_csv,brand,model})),
        variants: rows.variants.filter(v => !v.archived && !v.link && allowed.has(v.machine) && movements.has(v.exercise))
            .map(({id,exercise,machine}) => ({exercise_id:id,canonical_exercise_id:exercise,machine_id:machine}))
    };
}

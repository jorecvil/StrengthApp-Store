import { addEntry, entries, draftCatalog, checkLimits, keyOf, mergeLibrary, clone } from './library.js';
import { normalizeCatalogKey as norm } from './exerciseCatalog.js';
import { validate } from './validate.js';
import { MAX_IMPORT_BYTES } from './config.js';

const columns = ['tipo','id','nombre','grupo','patron','marca','modelo','alias'];
const quote = v => '"' + String(v || '').replace(/^([=+@-])/, "'$1").replaceAll('"','""') + '"';
export function catalogCSV(c) {
    const rows = [columns];
    for (const type of ['exercises','machines']) {
        for (const r of entries(c, type)) {
            rows.push([type === 'exercises' ? 'ejercicio' : 'maquina', r.id, r.name, r.group, r.pattern, r.brand, r.model, r.aliases?.join('|')]);
        }
    }
    return rows.map(row => row.map(quote).join(',')).join('\r\n');
}

function parseCSV(input) {
    const sep = input.split('\n')[0].includes(';') ? ';' : ',';
    const rows = [];
    let field = '', row = [], quoted = false;
    for (let i = 0; i <= input.length; i++) {
        const ch = input[i] ?? '\n';
        if (ch === '"') {
            if (quoted && input[i+1] === '"') { field += '"'; i++; }
            else quoted = !quoted;
        } else if (!quoted && (ch === sep || ch === '\n')) {
            row.push(field.trim().replace(/^'([=+@-])/, '$1'));
            field = '';
            if (ch === '\n') {
                if (row.some(Boolean)) rows.push(row);
                row = [];
            }
        } else field += ch;
    }
    if (quoted || rows.shift()?.map(norm).join() !== columns.join()) throw new Error('Cabecera esperada: ' + columns.join(','));
    return rows;
}

export function exportLibrary(c) {
    const catalogs = draftCatalog(c);
    // Las metas personales solo se trasladan en la copia de seguridad.
    delete catalogs.library.goals;
    return { payload_type: 'exercise_library', schema_version: 1, catalogs };
}

export function previewLibrary(raw, current) {
    const input = raw.replace(/^\uFEFF/, '').trim();
    if (!input || input.length > MAX_IMPORT_BYTES) throw new Error('Archivo vacío o demasiado grande.');
    const catalogs = draftCatalog(current);
    const changes = [];
    if (input.startsWith('{')) {
        const obj = JSON.parse(input);
        if (obj.payload_type !== 'exercise_library' || !obj.catalogs || obj.schema_version !== 1) throw new Error('Usa el JSON de Biblioteca, no un plan o un informe.');
        const incoming = validate.sanitizeCatalogs(obj.catalogs);
        for (const type of ['exercises','machines']) {
            const known = new Map(entries(catalogs,type).map(r => [r.id, r]));
            if (Object.keys(incoming[type]).length !== Object.keys(obj.catalogs[type] || {}).length) throw new Error('Hay identificadores o fichas inválidas.');
            for (const r of Object.values(incoming[type])) {
                const existing = known.get(r.id);
                if (existing) {
                    if (!existing.custom || norm(catalogs[type][r.id].name) !== norm(r.name)) throw new Error('ID en conflicto: ' + r.id);
                    continue;
                }
                if (entries(catalogs,type).some(item => item.terms.includes(norm(r.name)))) throw new Error('Nombre repetido: ' + r.name);
                catalogs[type][r.id] = r;
                changes.push('Alta · ' + r.name);
            }
        }
        if (incoming.library) delete incoming.library.goals;
        catalogs.library = mergeLibrary(catalogs.library, incoming.library);
        changes.push('Combinar preferencias, gimnasios y variantes. Se conservan las fichas locales en conflicto.');
    } else {
        const seen = new Set();
        for (const [i,row] of parseCSV(input).entries()) {
            const [kind,id,name,group,pattern,brand,model,aliases] = row;
            const type = norm(kind) === 'ejercicio' ? 'exercises' : norm(kind) === 'maquina' ? 'machines' : null;
            const fail = msg => { throw new Error('Fila ' + (i+2) + ' · ' + msg); };
            if (!type || !norm(name) || row.length !== columns.length || name.length > 100) fail('Revisa el tipo, nombre y número de columnas.');
            const all = entries(catalogs,type);
            const match = id ? all.find(r => r.id === id) : all.find(r => r.terms.includes(norm(name)));
            if (id && !match) fail('ID desconocido. Deja el ID vacío para un alta.');
            if (name !== match?.name && all.some(r => r.id !== match?.id && r.terms.includes(norm(name)))) fail('Nombre duplicado.');
            const entry = match || addEntry(catalogs,type,{ name,group,pattern }).entry;
            const key = keyOf(type,entry.id);
            if (seen.has(key)) fail('ID repetido.');
            seen.add(key);
            const patch = { name, group, pattern, brand, model, aliases: aliases.split('|').filter(Boolean) };
            if (match && Object.keys(patch).every(k => String(match[k] || '') === String(patch[k]))) continue;
            catalogs.library.prefs[key] = { ...catalogs.library.prefs[key], ...patch };
            changes.push((match ? 'Editar · ' : 'Alta · ') + name);
        }
    }
    checkLimits(catalogs);
    return { catalogs: draftCatalog(catalogs), changes };
}

export function resolveWeek(week, source, decisions = {}, remember = {}) {
    const catalogs = draftCatalog(source);
    const copy = clone(week);
    const questions = new Map();
    const registry = {};
    for (const type of ['exercises','machines']) {
        const all = entries(catalogs, type);
        const terms = new Map();
        for (const row of all) for (const token of row.terms) {
            if (!terms.has(token)) terms.set(token, []);
            terms.get(token).push(row);
        }
        registry[type] = { byId: new Map(all.map(r => [r.id,r])), terms };
    }
    function resolve(type, id, name, ex) {
        const { byId, terms } = registry[type];
        const exact = byId.get(id);
        const matches = terms.get(norm(name)) || [];
        if (exact && (!matches.length || matches.some(m => m.id === id))) return exact;
        if (!exact && matches.length === 1) return matches[0];
        const token = JSON.stringify([type,id,norm(name)]);
        if (!questions.has(token)) questions.set(token, { type, name, id, count: 0 });
        const question = questions.get(token);
        question.count++;
        const choice = decisions[token];
        if (choice === 'new') {
            const result = addEntry(catalogs, type, { name, group: ex.group, pattern: ex.pattern });
            return result.entry;
        }
        const selected=byId.get(choice);
        if (selected && remember[token] && norm(name) && !matches.length) {
            const pref=catalogs.library.prefs[keyOf(type,choice)] ||= {};
            pref.aliases=[...new Set([...(pref.aliases || []),name])];
        }
        return selected;
    }
    for (const session of copy.sessions) {
        for (const ex of session.exercises) {
            const rawId = ex.canonical_exercise_id || ex.exercise_id.split('-')[0];
            const entry = resolve('exercises', rawId, ex.name, ex);
            if (entry) ex.canonical_exercise_id = entry.id;
            const equipment = ex.equipment_csv_name || ex.machine_name;
            const machineId = ex.machine_id || ex.exercise_id.split('-').slice(1).join('-');
            if ((!equipment || ['general','sin_maquina'].includes(norm(equipment))) && !machineId) continue;
            if (machineId === 'general') continue;
            const machine = resolve('machines', machineId, equipment && equipment !== 'General' ? equipment : machineId, ex);
            if (machine) {
                ex.machine_id = machine.id;
                ex.equipment_csv_name = machine.equipment_csv;
                ex.machine_name = machine.name;
            }
        }
    }
    return { week: copy, catalogs, questions: [...questions].map(([token,q]) => ({token,...q})) };
}

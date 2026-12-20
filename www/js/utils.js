import { cleanLibrary } from './library.js';
/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE UTILIDADES Y SANITIZACIÓN
 * [SEC-03] Utilidades, Sanitización & Almacenamiento
 * ============================================================================
 */

import {
    STORE_KEY,
    DB_SCHEMA_VERSION,
    BACKUP_PREFIX,
    LOCALSTORAGE_QUOTA_WARN,
    LOCALSTORAGE_QUOTA_MAX
} from './config.js';
import { perf } from './perf.js';
import { buildVariantKeyForExercise, normalizeExerciseId, normalizeVariantKey } from './exerciseCatalog.js';

const yieldToMain = () => new Promise(resolve => setTimeout(resolve, 0));

const SAVE_DEBOUNCE_MS = 400;
const BACKUP_IDLE_MS = 30000;
const QUOTA_CHECK_MIN_BYTES = 3 * 1024 * 1024;
const QUOTA_CHECK_MIN_MS = 15000;

let pendingData = null;
let pendingBackupFn = null;
let backupNeeded = false;
let saveTimer = null;
let backupTimer = null;
let lastStoreBytes = 0;
let lastQuotaCheckAt = 0;
// [D.5] Aviso de fallo de guardado con throttling: sin esto el usuario pierde
// datos en silencio cuando la cuota de localStorage se llena.
let lastSaveErrorToastAt = 0;
const SAVE_ERROR_TOAST_MS = 30000;

const emptyCatalogs = () => ({ exercises: {}, machines: {} });

const emptyDb = () => ({
    schema_version: DB_SCHEMA_VERSION,
    weeks: {},
    seasons: {},
    catalogs: emptyCatalogs(),
    created_at: utils.isoNow(),
    modified_at: utils.isoNow()
});

const normalizeCatalogs = (raw) => {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const exercises = source.exercises && typeof source.exercises === 'object' && !Array.isArray(source.exercises) ? source.exercises : {};
    const machines = source.machines && typeof source.machines === 'object' && !Array.isArray(source.machines) ? source.machines : {};
    return { exercises, machines, ...(source.library ? { library: cleanLibrary(source.library) } : {}) };
};

const legacyExerciseKey = (exercise) => {
    const rawId = String(exercise?.exercise_id || '').trim();
    const id = normalizeExerciseId(rawId);
    const equipment = String(exercise?.equipment_csv_name || exercise?.machine_name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
    return id
        ? (equipment && !id.toLowerCase().includes(equipment) ? `${id}-${equipment}` : id)
        : `${String(exercise?.name || 'ejercicio').toLowerCase().replace(/[^a-z0-9]+/g, '_')}-${equipment || 'general'}`;
};

const remapPriorityKeys = (seasons, weeks, catalogs) => {
    const oldToNew = new Map();
    const originalCatalog = { machines:catalogs?.machines };
    Object.values(weeks || {}).forEach((week) => {
        (week?.sessions || []).forEach((session) => {
            (session?.exercises || []).forEach((exercise) => {
                const oldKey = legacyExerciseKey(exercise);
                const newKey = buildVariantKeyForExercise(exercise, originalCatalog);
                if (oldKey && newKey && oldKey !== newKey) oldToNew.set(oldKey, newKey);
            });
        });
    });

    const result = {};
    Object.entries(seasons || {}).forEach(([id, season]) => {
        if (!season || typeof season !== 'object' || Array.isArray(season)) return;
        const copy = { ...season };
        if (Array.isArray(season.priority_exercise_keys)) {
            const seen = new Set();
            copy.priority_exercise_keys = season.priority_exercise_keys
                .map((key) => oldToNew.get(key) || normalizeVariantKey(key))
                .filter((key) => {
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });
        }
        result[id] = copy;
    });
    return result;
};

export const utils = {
    // [AUD26-1/F-5] Expuestos para las rutas de backup/restore: un backup
    // estampado como v4 necesita el remapeo aquí porque migrateSchema solo
    // remapea < 4.
    normalizeCatalogs,
    remapPriorityKeys,
    esc: (str) => {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;')
            .replace(/`/g, '&#96;');
    },
    /**
     * Estima el consumo de localStorage y limpia backups antiguos si se acerca al límite.
     * Devuelve { ok, used, freed } para que el llamador pueda actuar.
     */
    quotaCheck: async (cleanupBackups = true) => {
        try {
            let total = 0;
            const keys = Object.keys(localStorage);
            const backupKeys = keys.filter(k => k.startsWith(BACKUP_PREFIX)).sort();
            const BATCH_SIZE = 50;
            for (let i = 0; i < keys.length; i++) {
                const v = localStorage.getItem(keys[i]);
                if (v !== null) total += v.length * 2;
                if (i % BATCH_SIZE === 0 && i > 0) await yieldToMain();
            }

            if (total < LOCALSTORAGE_QUOTA_WARN) {
                return { ok: true, used: total, freed: 0 };
            }

            await yieldToMain();
            let freed = 0;
            if (cleanupBackups && backupKeys.length > 2) {
                const toRemove = backupKeys.slice(0, backupKeys.length - 2);
                for (const k of toRemove) {
                    const v = localStorage.getItem(k);
                    if (v !== null) freed += v.length * 2;
                    localStorage.removeItem(k);
                }
            }

            const after = total - freed;
            return {
                ok: after < LOCALSTORAGE_QUOTA_MAX,
                used: after,
                freed: freed,
                total: total
            };
        } catch (e) {
            console.warn('quotaCheck error:', e);
            return { ok: false, used: 0, freed: 0, error: e.message };
        }
    },
    encodeParam: (str) => {
        return encodeURIComponent(String(str === null || str === undefined ? '' : str))
            .replace(/'/g, '%27')
            .replace(/"/g, '%22')
            .replace(/\\/g, '%5C');
    },
    decodeParam: (str) => {
        try {
            return decodeURIComponent(str || '');
        } catch (e) {
            console.warn('Error al decodificar parámetro:', e);
            return str || '';
        }
    },
    uuid: () => Date.now().toString(36) + Math.random().toString(36).substring(2, 10),
    isoNow: () => new Date().toISOString(),
    // [AUD26-1/U-11] Parsing decimal para teclados es-ES: acepta coma o punto
    // como separador decimal. Con type="text" inputmode="decimal" el IME puede
    // escribir cualquiera de los dos y un parseFloat pelado trunca "72,5" a 72.
    parseDecimal: (value) => {
        if (value === null || value === undefined || value === '') return null;
        const n = parseFloat(String(value).trim().replace(',', '.'));
        return Number.isFinite(n) ? n : null;
    },
    hapticsEnabled: () => {
        try { return localStorage.getItem('strength_save_vibration') !== 'off'; }
        catch { return true; }
    },
    haptic: (pattern = 15) => {
        if (!utils.hapticsEnabled()) return;
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
        } catch (_e) { /* noop */ }
    },
    formatDate: (isoString) => {
        if (!isoString) return '-';
        try {
            const d = new Date(isoString);
            if (isNaN(d.getTime())) return '-';
            return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
        } catch (e) {
            console.warn('Error al formatear fecha:', e);
            return '-';
        }
    },
    formatMonth: (monthKey) => {
        try {
            if (!monthKey || typeof monthKey !== 'string') return '-';
            const [year, month] = monthKey.split('-');
            const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
            const idx = parseInt(month, 10) - 1;
            if (idx >= 0 && idx < 12) {
                return `${months[idx]} ${year}`;
            }
            return monthKey;
        } catch (e) {
            console.warn('Error formateando mes:', e);
            return monthKey || '-';
        }
    },
    writeNow: (data, skipQuotaCheck = false) => {
        perf.begin('save');
        try {
            const json = JSON.stringify(data);
            lastStoreBytes = json.length * 2;
            if (!skipQuotaCheck && lastStoreBytes >= QUOTA_CHECK_MIN_BYTES && Date.now() - lastQuotaCheckAt >= QUOTA_CHECK_MIN_MS) {
                lastQuotaCheckAt = Date.now();
                utils.quotaCheck(true).then(quota => {
                    if (!quota.ok) console.warn('Cuota de localStorage casi agotada; se limpiaron backups antiguos.');
                }).catch(() => {});
            }
            localStorage.setItem(STORE_KEY, json);
            utils.scheduleBackup();
            return true;
        } catch (e) {
            console.error('Error al guardar en localStorage:', e);
            try {
                const keys = Object.keys(localStorage).filter(k => k.startsWith(BACKUP_PREFIX)).sort();
                if (keys.length > 2) {
                    keys.slice(0, keys.length - 2).forEach(k => localStorage.removeItem(k));
                }
                localStorage.setItem(STORE_KEY, JSON.stringify(data));
                utils.scheduleBackup();
                return true;
            } catch (retryErr) {
                console.error('Reintento de guardado fallido:', retryErr);
                utils.notifySaveError();
                return false;
            }
        } finally {
            perf.end('save');
        }
    },
    /**
     * [D.5] Aviso throttled de que el guardado definitivo falló.
     * `import()` diferido para no crear el ciclo utils.js ↔ ui.js.
     */
    notifySaveError: () => {
        const now = Date.now();
        if (now - lastSaveErrorToastAt < SAVE_ERROR_TOAST_MS) return;
        lastSaveErrorToastAt = now;
        import('./ui.js')
            .then(({ ui }) => ui.toast('⚠️ No se pudo guardar: almacenamiento lleno'))
            .catch(() => { /* noop */ });
    },
    scheduleBackup: () => {
        if (!backupNeeded) return;
        if (backupTimer) clearTimeout(backupTimer);
        backupTimer = setTimeout(() => {
            backupTimer = null;
            utils.flushBackup();
        }, BACKUP_IDLE_MS);
    },
    flushBackup: (opts = {}) => {
        if (backupTimer) {
            clearTimeout(backupTimer);
            backupTimer = null;
        }
        if (!backupNeeded) return;
        backupNeeded = false;
        const fn = pendingBackupFn;
        pendingBackupFn = null;
        if (fn) {
            try {
                const result = fn({ sync: Boolean(opts.sync) });
                if (result && typeof result.catch === 'function') result.catch(() => {});
            } catch (e) {
                console.error('Error en backup pendiente:', e);
            }
        }
    },
    flushSave: (opts = {}) => {
        if (saveTimer) {
            clearTimeout(saveTimer);
            saveTimer = null;
        }
        const data = pendingData;
        pendingData = null;
        let ok = true;
        if (data) {
            ok = utils.writeNow(data, false);
            // Si la escritura falló (p. ej. cuota llena) no se tira el cambio:
            // se recola para el siguiente intento en lugar de perderlo en silencio.
            if (!ok && !pendingData) pendingData = data;
        }
        if (opts.final) utils.flushBackup({ sync: true });
        return ok;
    },
    save: (data, backupAuto, skipQuotaCheck = false) => {
        try {
            data.schema_version = DB_SCHEMA_VERSION;
            data.modified_at = utils.isoNow();

            if (backupAuto) {
                pendingBackupFn = backupAuto;
                backupNeeded = true;
            }

            if (skipQuotaCheck) {
                if (saveTimer) {
                    clearTimeout(saveTimer);
                    saveTimer = null;
                }
                pendingData = null;
                return utils.writeNow(data, true);
            }

            pendingData = data;
            if (saveTimer) clearTimeout(saveTimer);
            saveTimer = setTimeout(() => {
                saveTimer = null;
                const d = pendingData;
                pendingData = null;
                // [AUD26-1/F-1] Si la escritura falla (p. ej. cuota llena) el
                // cambio NO se descarta: se recola para el próximo flushSave
                // (visibilitychange/pagehide) o save, igual que flushSave().
                if (d && !utils.writeNow(d, false)) pendingData = d;
            }, SAVE_DEBOUNCE_MS);
            return true;
        } catch (e) {
            console.error('Error al programar guardado:', e);
            return false;
        }
    },
    load: () => {
        const raw = localStorage.getItem(STORE_KEY);
        if (!raw) {
            return emptyDb();
        }
        try {
            const data = JSON.parse(raw);
            return utils.migrateSchema(data);
        } catch (e) {
            console.error('Datos corruptos en localStorage:', e);
            // FIX [H1]: Antes de devolver una BD vacía (que pisaría el blob
            // corrupto en el próximo `save`), preservamos los bytes crudos
            // bajo un prefijo distinto al de backups para no contaminar
            // `backup.list()`. El load siguiente partirá de BD vacía y la
            // copia de recuperación queda accesible manualmente.
            let preserved = false;
            try {
                localStorage.setItem(`${STORE_KEY}__recover__${utils.isoNow()}`, raw);
                preserved = true;
            } catch (_recoverErr) { /* sin cuota ni para la copia */ }
            if (!preserved) {
                // [AUD26-1/F-7] Sin copia de recuperación, el próximo save
                // normal pisaría el blob corrupto sin rastro: se deja un
                // marcador pequeño (prefijo truncado) y se hace visible la
                // pérdida — el trago de datos silencioso es peor que el ruido.
                try {
                    localStorage.setItem(`${STORE_KEY}__corrupt__${utils.isoNow()}`,
                        `CORRUPTO (sin cuota para la copia completa) — prefijo:\n${String(raw).slice(0, 2000)}`);
                } catch (_markerErr) { /* cuota cero real: el console queda como rastro */ }
                import('./ui.js').then(({ ui }) => ui.toast('⚠️ Datos corruptos sin copia de recuperación (almacenamiento lleno)')).catch(() => {});
            }
            try { localStorage.removeItem(STORE_KEY); } catch (_removeErr) { /* noop */ }
            return emptyDb();
        }
    },
    migrateSchema: (data) => {
        if (!data || typeof data !== 'object') {
            return emptyDb();
        }
        if (!data.weeks || typeof data.weeks !== 'object') {
            data.weeks = {};
        }
        if (!data.schema_version || data.schema_version < 2) {
            data.schema_version = 2;
            data.created_at = data.created_at || utils.isoNow();
            data.modified_at = utils.isoNow();
            Object.values(data.weeks).forEach(w => {
                if (!w.week) w.week = { week_id: utils.uuid(), week_number: 1 };
                w.week.modified_at = w.week.modified_at || w.generated_at || utils.isoNow();
                if (!Array.isArray(w.sessions)) w.sessions = [];
                w.sessions.forEach(s => {
                    s.modified_at = s.modified_at || utils.isoNow();
                    if (!Array.isArray(s.exercises)) s.exercises = [];
                    s.exercises.forEach(e => {
                        e.modified_at = e.modified_at || utils.isoNow();
                        if (!e.execution) e.execution = { sets: [] };
                        if (!Array.isArray(e.execution.sets)) e.execution.sets = [];
                    });
                });
            });
            try {
                localStorage.setItem(STORE_KEY, JSON.stringify(data));
            } catch (err) {
                console.warn('No se pudo guardar la migración inmediatamente:', err);
            }
        }
        const needsV3Migration = data.schema_version < 3;
        data.seasons = data.seasons && typeof data.seasons === 'object' ? data.seasons : {};
        const activeSeasons = Object.values(data.seasons).filter(season => season && !season.end_date).sort((a, b) => {
            const timestamp = (value) => Number.isNaN(new Date(value).getTime()) ? -Infinity : new Date(value).getTime();
            return timestamp(b.modified_at) - timestamp(a.modified_at) || timestamp(b.created_at) - timestamp(a.created_at) || String(b.season_id).localeCompare(String(a.season_id));
        });
        if (activeSeasons.length > 1) {
            const winner = activeSeasons[0];
            activeSeasons.slice(1).forEach((season) => {
                const close = new Date(`${winner.start_date}T12:00:00`);
                close.setDate(close.getDate() - 1);
                const date = `${close.getFullYear()}-${String(close.getMonth() + 1).padStart(2, '0')}-${String(close.getDate()).padStart(2, '0')}`;
                season.end_date = date >= season.start_date ? date : season.start_date;
            });
        }
        Object.values(data.weeks).forEach(w => (w.sessions || []).forEach(s => {
            if (s.scheduled_date === undefined) s.scheduled_date = null;
            (s.exercises || []).forEach(e => (e.execution?.sets || []).forEach(set => {
                if (set.rir_is_open_ended === undefined) set.rir_is_open_ended = false;
                if (set.rir !== 4) set.rir_is_open_ended = false;
            }));
        }));
        if (needsV3Migration) {
            data.schema_version = 3;
            data.modified_at = utils.isoNow();
            try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (err) { console.warn('No se pudo guardar la migración v3:', err); }
        }
        if (!data.seasons || typeof data.seasons !== 'object') data.seasons = {};

        // [F2] Migración aditiva v3 → v4. Antes de persistir se guarda una
        // copia pre-v4; si falla la copia o la escritura, se devuelve la BD
        // original sin marcar schema 4.
        if (data.schema_version < 4) {
            const catalogs = normalizeCatalogs(data.catalogs);
            const seasons = remapPriorityKeys(data.seasons, data.weeks, catalogs);
            const v4Data = {
                ...data,
                schema_version: 4,
                catalogs,
                seasons,
                modified_at: utils.isoNow()
            };
            try {
                localStorage.setItem(`${STORE_KEY}__pre_v4`, JSON.stringify(data));
            } catch (err) {
                console.warn('No se pudo guardar la copia pre-v4; migración cancelada:', err);
                return data;
            }
            try {
                localStorage.setItem(STORE_KEY, JSON.stringify(v4Data));
            } catch (err) {
                console.warn('No se pudo persistir la migración v4; datos v3 intactos:', err);
                return data;
            }
            return v4Data;
        }

        data.catalogs = normalizeCatalogs(data.catalogs);
        return data;
    },
    download: async (data, filename) => {
        const text = JSON.stringify(data, null, 2);
        if (window.Capacitor && Capacitor.isNativePlatform()) {
            const { Filesystem, Share } = Capacitor.Plugins;
            try {
                await Filesystem.writeFile({ path: filename, data: text, directory: 'CACHE', encoding: 'utf8' });
                const uriResult = await Filesystem.getUri({ directory: 'CACHE', path: filename });
                await Share.share({ title: 'Backup Strength Tracker', files: [uriResult.uri] });
            } catch (e) {
                console.warn('Error en Filesystem/Share nativo:', e);
                navigator.clipboard.writeText(text);
            }
        } else {
            const blob = new Blob([text], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }
    },
    downloadCSV: async (csv, filename) => {
        // [T-18] BOM UTF-8 para que Excel respete acentos y tildes.
        const payload = `\uFEFF${csv}`;
        if (window.Capacitor && Capacitor.isNativePlatform()) {
            try {
                const { Filesystem, Share } = Capacitor.Plugins;
                await Filesystem.writeFile({ path: filename, data: payload, directory: 'CACHE', encoding: 'utf8' });
                const uriResult = await Filesystem.getUri({ directory: 'CACHE', path: filename });
                await Share.share({ title: 'Exportar CSV', files: [uriResult.uri] });
                return 'native';
            } catch(e) {
                console.warn('Error al exportar CSV nativo:', e);
                try {
                    await navigator.clipboard.writeText(payload);
                    return 'clipboard';
                } catch (clipboardError) {
                    console.warn('Tampoco se pudo copiar el CSV al portapapeles:', clipboardError);
                    return 'failed';
                }
            }
        }
        const blob = new Blob([payload], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        return 'download';
    },
    applyThemeColor: (theme) => {
        try {
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d2521' : '#f2efe8');
        } catch (_e) { /* noop */ }
    },
    initTheme: () => {
        const saved = localStorage.getItem('strength_app_theme');
        let theme = 'dark';
        if (saved) { theme = saved; }
        else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) { theme = 'light'; }
        document.body.className = theme;
        if (document.documentElement) document.documentElement.style.colorScheme = theme;
        utils.applyThemeColor(theme);
    },
    toggleTheme: () => {
        const current = document.body.className;
        const next = current === 'dark' ? 'light' : 'dark';
        document.body.className = next;
        if (document.documentElement) document.documentElement.style.colorScheme = next;
        localStorage.setItem('strength_app_theme', next);
        utils.applyThemeColor(next);
    }
};

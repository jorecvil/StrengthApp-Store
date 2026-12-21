/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE BACKUP
 * [SEC-05] Motor de Copias de Seguridad
 * ============================================================================
 */

import { DB_SCHEMA_VERSION, BACKUP_PREFIX, BACKUP_KEEP_COUNT } from './config.js';
import { utils } from './utils.js';

const yieldToMain = () => new Promise(resolve => setTimeout(resolve, 0));

export const backup = {
    auto: async (opts = {}) => {
        try {
            const data = opts.data || utils.load();
            const snapshot = JSON.stringify({...data,backup_reason:opts.reason || 'Automática'});
            // En el cierre de la página (pagehide) no hay garantía de que un
            // setTimeout llegue a ejecutarse: en modo síncrono se escribe ya.
            if (!opts.sync) await yieldToMain();
            let ts = utils.isoNow();
            while (localStorage.getItem(BACKUP_PREFIX+ts)) ts = new Date(Date.parse(ts)+1).toISOString();
            const backupKey = `${BACKUP_PREFIX}${ts}`;
            localStorage.setItem(backupKey, snapshot);
            if (localStorage.getItem(backupKey)!==snapshot) throw new Error('Error al comprobar la copia');
            const allKeys = Object.keys(localStorage);
            const backupKeys = allKeys.filter(k => k.startsWith(BACKUP_PREFIX)).sort().reverse();
            if (backupKeys.length > BACKUP_KEEP_COUNT) {
                backupKeys.slice(BACKUP_KEEP_COUNT).forEach(k => localStorage.removeItem(k));
            }
            return ts;
        } catch(e) {
            console.error('Error backup:', e);
        }
    },
    list: () => Object.keys(localStorage)
        .filter(k => k.startsWith(BACKUP_PREFIX))
        .map(k => k.replace(BACKUP_PREFIX, ''))
        .sort()
        .reverse(),
    get: (timestamp) => {
        const data = localStorage.getItem(`${BACKUP_PREFIX}${timestamp}`);
        if (!data) return null;
        try {
            return JSON.parse(data);
        } catch (e) {
            console.warn('Backup corrupto:', e);
            return null;
        }
    },
    getLatest: () => {
        const timestamps = backup.list();
        if (timestamps.length === 0) return null;
        return backup.get(timestamps[0]);
    },
    validateIntegrity: (data) => {
        if (!data || typeof data !== 'object') throw new Error('Backup corrupto: no es un objeto');
        if (!data.weeks || typeof data.weeks !== 'object') throw new Error('Backup corrupto: falta weeks');
        const schemaVersion = parseInt(data.schema_version, 10);
        if (isNaN(schemaVersion) || schemaVersion < 1) throw new Error('Backup corrupto: schema_version inválido');
        return true;
    },
    download: async (timestamp, toastFn) => {
        const data = backup.get(timestamp);
        if (!data) {
            // FIX [H5]: el dispatcher ignora el retorno; sin toast el usuario
            // no sabe por qué no se descargó nada.
            if (toastFn) toastFn('⚠️ Backup no encontrado');
            return false;
        }
        const backupFile = { backup_meta: { timestamp: timestamp, created_at: new Date().toISOString(), version: String(DB_SCHEMA_VERSION) }, data: data };
        await utils.download(backupFile, `strength_backup_${timestamp.replace(/[:.]/g, '-')}.json`);
        return true;
    },
    downloadAll: async () => {
        const timestamps = backup.list();
        if (timestamps.length === 0) return false;
        // [AUD26-1/F-6] No contaminar la exportación con null: una copia de
        // emergencia debe poder reimportarse aunque el backup más reciente
        // sea ilegible (los nulos se cuentan en export_meta).
        const allBackups = [];
        let unreadable = 0;
        timestamps.forEach(timestamp => {
            const data = backup.get(timestamp);
            if (data) allBackups.push({ timestamp: timestamp, data: data });
            else unreadable += 1;
        });
        if (allBackups.length === 0) return false;
        const exportFile = { export_meta: { created_at: new Date().toISOString(), version: String(DB_SCHEMA_VERSION), total_backups: allBackups.length, unreadable_skipped: unreadable }, backups: allBackups };
        await utils.download(exportFile, `strength_backups_all_${new Date().toISOString().split('T')[0]}.json`);
        return true;
    },
    restore: async (timestamp, actions, toastFn) => {
        const data = backup.get(timestamp);
        if (!data) { toastFn('⚠️ Backup no encontrado'); return false; }

        try {
            backup.validateIntegrity(data);
        } catch (e) {
            toastFn(`⚠️ ${e.message}`);
            return false;
        }

        toastFn('⏳ Restaurando...');
        await yieldToMain();

        // [AUD26-1/F-5] Los backups llevan schema v4 estampado: remapear las
        // claves legacy de prioridad antes de guardar (migrateSchema solo
        // remapea < 4; si no, quedan muertas para temporadas/analytics).
        const catalogs = utils.normalizeCatalogs(data.catalogs);
        const seasons = utils.remapPriorityKeys(data.seasons, data.weeks, catalogs);
        const restoredData = { ...data, schema_version: DB_SCHEMA_VERSION, catalogs, seasons };

        // Copia de seguridad PREVIA al reemplazo: si el backup elegido era el
        // equivocado, la copia recién creada permite volver atrás.
        if (!utils.flushSave() || !await backup.auto({sync:true,reason:'Antes de restaurar'})) {
            toastFn('No se pudo crear una copia previa por almacenamiento lleno o no disponible. Restauración cancelada.');
            return false;
        }
        delete restoredData.backup_reason;

        const { setDb } = await import('./data.js');
        // FIX [H2]: `utils.save` puede devolver false si la cuota se agota
        // incluso tras podar backups. Sin este chequeo el usuario veía
        // "✓ Backup restaurado" sin que la BD hubiera cambiado.
        const saved = utils.save(restoredData, null, true);
        if (!saved) {
            toastFn('⚠️ No se pudo restaurar: almacenamiento lleno');
            return false;
        }
        await yieldToMain();
        const newDb = utils.load();
        setDb(newDb);
        toastFn('✓ Backup restaurado');
        await actions.goHome();
        return true;
    }
};

import { checkpoint, recordImport } from './recovery.js';
import { checkLimits, mergeLibrary } from './library.js';
/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE FUSIÓN
 * [SEC-06] Motor de Fusión & Resolución de Conflictos
 * ============================================================================
 */

import { utils } from './utils.js';
import { getState, setState, setDb, getDb } from './data.js';
import { ui } from './ui.js';
import { backup } from './backup.js';
import { EXERCISE_CATALOG, MACHINE_CATALOG } from './exerciseCatalog.js';

const TIMESTAMP_TOLERANCE_MS = 5000;
const yieldToMain = () => new Promise(resolve => setTimeout(resolve, 0));

export const mergeEngine = {
    detectSessionConflict: (localS, incomingS) => {
        if (!localS || !incomingS) return false;
        const localSetsDone = (localS.exercises || []).reduce((acc, e) => acc + (e.execution?.sets?.filter(s => s.reps > 0).length || 0), 0);
        const incomingSetsDone = (incomingS.exercises || []).reduce((acc, e) => acc + (e.execution?.sets?.filter(s => s.reps > 0).length || 0), 0);

        if (localSetsDone === 0 && incomingSetsDone > 0) return false;
        if (incomingSetsDone === 0 && localSetsDone > 0) return false;
        if (localSetsDone === 0 && incomingSetsDone === 0) return false;

        const localTs = localS.modified_at ? new Date(localS.modified_at).getTime() : NaN;
        const incomingTs = incomingS.modified_at ? new Date(incomingS.modified_at).getTime() : NaN;
        if (!isNaN(localTs) && !isNaN(incomingTs)) {
            const diff = Math.abs(localTs - incomingTs);
            if (diff > TIMESTAMP_TOLERANCE_MS) return false;
        }

        const localJSON = JSON.stringify(localS.exercises || []);
        const incomingJSON = JSON.stringify(incomingS.exercises || []);
        return localJSON !== incomingJSON;
    },
    pickLatest: (localS, incomingS) => {
        const localTs = localS?.modified_at ? new Date(localS.modified_at).getTime() : NaN;
        const incomingTs = incomingS?.modified_at ? new Date(incomingS.modified_at).getTime() : NaN;
        const localOk = !isNaN(localTs);
        const incomingOk = !isNaN(incomingTs);
        if (localOk && incomingOk) {
            return incomingTs >= localTs ? incomingS : localS;
        }
        // [AUD26-1/F-4] Sin timestamp válido el lado se considera "perdido" en
        // LWW: gana el que sí tiene timestamp. Antes un incoming sin
        // modified_at (recién estampado con "ahora" por la sanitización, p. ej.
        // un backup antiguo o un plan importado) pisaba ediciones locales
        // recientes anunciándolo como fusión sin conflictos.
        if (localOk) return localS;
        if (incomingOk) return incomingS;
        return null;
    },
    mergeCatalogs: (localCatalogs, incomingCatalogs) => {
        const local = localCatalogs && typeof localCatalogs === 'object' ? localCatalogs : {};
        const result = {
            exercises: { ...(local.exercises || {}) },
            machines: { ...(local.machines || {}) }
        };

        const apply = (type, baseCatalog, incoming) => {
            if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return;
            Object.entries(incoming).forEach(([key, item]) => {
                if (!item || typeof item !== 'object' || Array.isArray(item)) return;
                const id = String(item.id || key || '').trim();
                // Los catálogos base viven en código y nunca se sobrescriben.
                if (!id || Object.prototype.hasOwnProperty.call(baseCatalog, id)) return;
                const current = result[type][id];
                if (!current || String(item.modified_at || '') >= String(current.modified_at || '')) {
                    result[type][id] = item;
                }
            });
        };

        apply('exercises', EXERCISE_CATALOG, incomingCatalogs?.exercises);
        apply('machines', MACHINE_CATALOG, incomingCatalogs?.machines);
        checkLimits(result);
        if (local.library || incomingCatalogs?.library) result.library = mergeLibrary(local.library, incomingCatalogs?.library);
        return result;
    },
    startDataMerge: async (importedData, actions, toastFn) => {
        toastFn('⏳ Fusionando datos...');
        await yieldToMain();

        // [B.1] El debounce de 400 ms puede tener cambios sin persistir:
        // vuelco antes de copiar el backup y trabajo sobre la referencia en
        // memoria. utils.load() devolvía una copia de localStorage, y el
        // setDb() posterior destruía los cambios pendientes.
        let beforeImport;
        try { beforeImport=await checkpoint(); }
        catch (e) {toastFn('⚠️ '+e.message);return false;}
        await yieldToMain();

        const currentData = { ...getDb() };
        await yieldToMain();

        const conflicts = [];
        const mergedWeeks = { ...currentData.weeks };
        const mergedSeasons = { ...currentData.seasons };
        const mergedCatalogs = mergeEngine.mergeCatalogs(currentData.catalogs, importedData.catalogs);

        // A confirmed plan contains a draft of this device's own catalog, including new aliases.
        if (importedData.planImport && importedData.catalogs?.library) {
            mergedCatalogs.library=mergeLibrary(importedData.catalogs.library,currentData.catalogs?.library);
        }
        const incomingSeasons = Object.values(importedData.seasons || {});
        for (let si = 0; si < incomingSeasons.length; si++) {
            const incomingSeason = incomingSeasons[si];
            const localSeason = mergedSeasons[incomingSeason.season_id];
            if (!localSeason || new Date(incomingSeason.modified_at).getTime() >= new Date(localSeason.modified_at).getTime()) {
                mergedSeasons[incomingSeason.season_id] = incomingSeason;
            }
            if (si % 5 === 0 && si > 0) await yieldToMain();
        }
        await yieldToMain();

        const incomingWeeks = Object.values(importedData.weeks || {});
        for (let wi = 0; wi < incomingWeeks.length; wi++) {
            const incomingWeek = incomingWeeks[wi];
            const weekId = incomingWeek.week.week_id;
            const existingWeek = mergedWeeks[weekId];

            if (!existingWeek) {
                mergedWeeks[weekId] = incomingWeek;
            } else {
                const mergedSessions = [...existingWeek.sessions];
                const existingSessionMap = new Map();
                mergedSessions.forEach((s, idx) => existingSessionMap.set(s.session_id, { session: s, index: idx }));

                for (const incomingSession of incomingWeek.sessions) {
                    const existing = existingSessionMap.get(incomingSession.session_id);
                    if (!existing) {
                        mergedSessions.push(incomingSession);
                    } else {
                        // Al corregir un plan externo nunca reemplazar una sesión ya iniciada.
                        if (importedData.planImport && (['completed','in_progress'].includes(existing.session.session_completion?.status)
                            || existing.session.exercises?.some(e=>e.execution?.sets?.some(set=>set.reps>0)))) continue;
                        const isConflict = mergeEngine.detectSessionConflict(existing.session, incomingSession);
                        if (isConflict) {
                            conflicts.push({
                                type: 'session',
                                weekId: weekId,
                                weekNumber: existingWeek.week.week_number,
                                sessionId: incomingSession.session_id,
                                local: existing.session,
                                incoming: incomingSession
                            });
                        } else {
                            const incomingSets = (incomingSession.exercises || []).reduce((acc, e) => acc + (e.execution?.sets?.filter(s => s.reps > 0).length || 0), 0);
                            const localSets = (existing.session.exercises || []).reduce((acc, e) => acc + (e.execution?.sets?.filter(s => s.reps > 0).length || 0), 0);

                            if (localSets === 0 && incomingSets > 0) {
                                mergedSessions[existing.index] = incomingSession;
                            } else if (incomingSets === 0 && localSets > 0) {
                                mergedSessions[existing.index] = existing.session;
                            } else {
                                const latest = mergeEngine.pickLatest(existing.session, incomingSession);
                                if (latest) {
                                    mergedSessions[existing.index] = latest;
                                } else if (incomingSets >= localSets) {
                                    mergedSessions[existing.index] = incomingSession;
                                }
                            }
                        }
                    }
                }

                mergedWeeks[weekId] = {
                    ...existingWeek,
                    sessions: mergedSessions,
                    modified_at: utils.isoNow()
                };
            }
            if (wi % 3 === 0) await yieldToMain();
        }

        if (conflicts.length > 0) {
            const state = getState();
            setState({
                ...state,
                beforeImport,
                pendingMergeData: mergedWeeks,
                pendingMergeSeasons: mergedSeasons,
                pendingMergeCatalogs: mergedCatalogs,
                conflictQueue: conflicts,
                currentConflictIndex: 0,
                modal: 'conflict'
            });
            await ui.render();
        } else {
            currentData.weeks = mergedWeeks;
            currentData.seasons = mergedSeasons;
            currentData.catalogs = mergedCatalogs;
            // [AUD26-1/F-3] La rama sin conflictos también debe comprobar el
            // guardado: antes ignoraba el retorno y tosteaba éxito aunque la
            // escritura hubiera fallado (cuota llena) → pérdida total al recargar.
            const saved = utils.save(currentData, backup.auto, true);
            if (!saved) {
                toastFn('⚠️ No se pudo guardar la fusión: almacenamiento lleno');
                return false;
            }
            setDb(currentData);
            recordImport(beforeImport);
            toastFn('✓ Datos fusionados sin conflictos');
            const state = getState();
            setState({ ...state, modal: null });
            await actions.goHome();
        }
    }
};

/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE DATOS Y ESTADO
 * [SEC-02] Modelo de Datos & Estado Reactivo
 * ============================================================================
 */

import { utils } from './utils.js';

let db = utils.load();
// Las metas 1.2 estaban fuera de los backups. Mantener el original hasta que se guarde la BD.
if (db.catalogs && !db.catalogs.library?.goals) {
    for (const key of Object.keys(localStorage)) {
        if (!key.startsWith('strength_goal_v1:')) continue;
        try {
            const id = key.slice('strength_goal_v1:'.length);
            if (!/^[a-zA-Z0-9_-]+$/.test(id) || Object.hasOwn(Object.prototype,id)) continue;
            const goal = JSON.parse(localStorage.getItem(key));
            db.catalogs.library ||= {};
            db.catalogs.library.goals ||= {};
            db.catalogs.library.goals[id] = goal;
        } catch { /* Una preferencia ilegible no bloquea el arranque. */ }
    }
}
let state = {
    view: 'home',
    activeWeekId: null,
    activeSessionId: null,
    activeExerciseId: null,
    historyExercise: null,
    modal: null,
    setModal: null,
    conflictQueue: [],
    currentConflictIndex: 0,
    pendingMergeData: null,
    pendingMergeSeasons: null,
    pendingMergeCatalogs: null,
    selectedRIR: null,
    selectedRIRIsOpenEnded: false,
    analyticsPeriod: 'active_season',
    analyticsExerciseKey: null,
    analyticsSeasonId: null,
    renderCount: 0,
    planesPage: 0,
    planesQuery: '',
    historyPage: 0,
    historyQuery: '',
    analyticsObsPage: 0,
    recordsPage: 0,
};

export const getDb = () => db;
export const setDb = (newDb) => { db = newDb; };
export const getState = () => state;
export const setState = (newState) => { state = newState; };

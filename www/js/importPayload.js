/**
 * ============================================================================
 * STRENGTH TRACKER — IMPORTACIÓN
 * [F1] Parser único para semana, día y backup.
 * ============================================================================
 *
 * Los usuarios pegan JSON generado por LLMs o editores. Es habitual recibir:
 * - BOM al inicio;
 * - un bloque Markdown ```json ... ```;
 * - prosa alrededor ("Aquí tienes el plan...");
 * - objetos con llaves dentro de strings.
 *
 * Este módulo normaliza el texto sin relajar la validación posterior.
 * No conoce la BD y no escribe nada: sólo devuelve un objeto parseado.
 */

import { MAX_IMPORT_BYTES } from './config.js';

const FENCE_PATTERN = /```(?:json)?\s*([\s\S]*?)```/gi;
const MAX_CANDIDATES = 20;

function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stripBom(text) {
    return String(text).replace(/\uFEFF/g, '');
}

function parseObject(text) {
    const obj = JSON.parse(text);
    if (!isPlainObject(obj)) {
        throw new Error('El JSON debe contener un objeto');
    }
    return obj;
}

/**
 * Extrae el primer objeto balanceado que empieza en `start`.
 * Respeta strings y escapes para no contar llaves interiores.
 */
function extractBalanced(text, start) {
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < text.length; i += 1) {
        const char = text[i];

        if (inString) {
            if (escaped) {
                escaped = false;
            } else if (char === '\\') {
                escaped = true;
            } else if (char === '"') {
                inString = false;
            }
            continue;
        }

        if (char === '"') {
            inString = true;
        } else if (char === '{') {
            depth += 1;
        } else if (char === '}') {
            depth -= 1;
            if (depth === 0) return text.slice(start, i + 1);
            if (depth < 0) return null;
        }
    }

    return null;
}

function tryParse(text) {
    try {
        return parseObject(text.trim());
    } catch (_error) {
        return null;
    }
}

function findObjectInText(text) {
    let index = text.indexOf('{');
    let attempts = 0;

    while (index >= 0 && attempts < MAX_CANDIDATES) {
        const candidate = extractBalanced(text, index);
        if (candidate) {
            const parsed = tryParse(candidate);
            if (parsed) return parsed;
        }
        index = text.indexOf('{', index + 1);
        attempts += 1;
    }

    return null;
}

/**
 * Parsea texto de importación.
 * @param {string} raw
 * @param {{maxChars?: number}} options
 * @returns {object}
 */
function parse(raw, { maxChars = MAX_IMPORT_BYTES } = {}) {
    if (typeof raw !== 'string' || raw.trim() === '') {
        throw new Error('Entrada vacía o no es texto');
    }
    if (raw.length > maxChars) {
        throw new Error('El archivo excede el tamaño máximo permitido');
    }

    const text = stripBom(raw).trim();

    // Un array JSON no es un payload válido, aunque contenga objetos dentro.
    // Se rechaza antes de intentar extraer un objeto embebido.
    if (text.startsWith('[')) {
        throw new Error('El JSON debe contener un objeto');
    }

    // 1. JSON puro (camino rápido y compatible).
    try {
        return parseObject(text);
    } catch (directError) {
        // 2. Bloques Markdown.
        FENCE_PATTERN.lastIndex = 0;
        let match = FENCE_PATTERN.exec(text);
        while (match) {
            const parsed = tryParse(match[1]);
            if (parsed) return parsed;
            match = FENCE_PATTERN.exec(text);
        }

        // 3. Objeto embebido en prosa.
        const embedded = findObjectInText(text);
        if (embedded) return embedded;

        if (directError instanceof SyntaxError) {
            throw new Error(`JSON malformado: ${directError.message}`, { cause: directError });
        }
        throw directError;
    }
}

/**
 * Detecta el tipo de payload sin validar su contenido interno.
 * @param {object} obj
 * @returns {'week'|'session'|'backup'|'unknown'}
 */
function detectType(obj) {
    if (!isPlainObject(obj)) return 'unknown';

    if (obj.backup_meta && isPlainObject(obj.data)) return 'backup';
    if (isPlainObject(obj.weeks)) return 'backup';
    if (obj.export_meta && Array.isArray(obj.backups)) return 'backup';

    if (obj.payload_type === 'week_result') return 'result';
    if (['training_catalog','exercise_library'].includes(obj.payload_type)) return 'catalog';
    if (obj.payload_type === 'session') return 'session';
    if (isPlainObject(obj.session)) return 'session';

    if ((obj.week || obj.week_ref) && Array.isArray(obj.sessions)) return 'week';

    // Un día exportado puede venir como `sessions: [unaSesión]` sin week_ref.
    if (Array.isArray(obj.sessions) && obj.sessions.length === 1 && !obj.week && !obj.week_ref) {
        return 'session';
    }

    return 'unknown';
}

const TYPE_LABEL = {
    week: 'una semana',
    session: 'un día/sesión',
    backup: 'un backup'
};

/**
 * Falla con un mensaje accionable cuando el payload no es del tipo esperado.
 */
function assertType(detected, expected) {
    if (detected === expected) return;
    if (detected === 'result') throw new Error('Es un informe de resultados. Importa el plan de la próxima semana.');
    if (detected === 'catalog') throw new Error('Es un catálogo. Abre Biblioteca para gestionar tus fichas.');
    if (expected === 'week' && detected === 'session') {
        throw new Error('El archivo contiene un día/sesión, no una semana. Usa la importación de día.');
    }
    if (expected === 'week' && detected === 'backup') {
        throw new Error('El archivo parece un backup. Usa Backups para restaurarlo.');
    }
    if (expected === 'backup' && detected === 'week') {
        throw new Error('El archivo es una semana, no un backup. Usa Importar plan.');
    }
    if (expected === 'backup' && detected === 'session') {
        throw new Error('El archivo es un día/sesión, no un backup. Usa Importar día.');
    }
    if (expected === 'session' && detected === 'week') {
        throw new Error('El archivo es una semana completa, no un día/sesión. Usa Importar plan.');
    }
    if (expected === 'session' && detected === 'backup') {
        throw new Error('El archivo parece un backup. Usa Backups para restaurarlo.');
    }

    const expectedLabel = TYPE_LABEL[expected] || expected;
    const detectedLabel = detected === 'unknown' ? 'un formato desconocido' : TYPE_LABEL[detected] || detected;
    throw new Error(`El archivo no parece ${expectedLabel} válido (detectado: ${detectedLabel}).`);
}

export const importPayload = {
    parse,
    detectType,
    assertType,
    // Exportado para tests y para futuras importaciones de día.
    extractBalanced
};

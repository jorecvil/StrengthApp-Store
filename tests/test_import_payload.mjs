// F1: contrato del parser único de importación.
// Debe aceptar JSON puro, BOM, fences Markdown y prosa sin relajar la validación.
import assert from 'node:assert/strict';

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { importPayload } = await import(moduleUrl('importPayload.js'));

let passed = 0;
const test = (name, fn) => {
    try {
        fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

const WEEK = {
    week_ref: { week_id: 'w1', week_number: 1 },
    sessions: []
};

console.log('--- F1: parser de importación ---');

test('acepta JSON puro', () => {
    assert.deepEqual(importPayload.parse(JSON.stringify(WEEK)), WEEK);
});

test('acepta BOM al inicio', () => {
    assert.deepEqual(importPayload.parse(`\uFEFF${JSON.stringify(WEEK)}`), WEEK);
});

test('acepta fences Markdown con json', () => {
    const raw = `Aquí tienes la semana:\n\n\`\`\`json\n${JSON.stringify(WEEK)}\n\`\`\`\n\nCualquier duda, avísame.`;
    assert.deepEqual(importPayload.parse(raw), WEEK);
});

test('acepta fences sin lenguaje', () => {
    const raw = `\`\`\`\n${JSON.stringify(WEEK)}\n\`\`\``;
    assert.deepEqual(importPayload.parse(raw), WEEK);
});

test('acepta prosa antes y después del objeto', () => {
    const raw = `Claro. Este es el plan:\n${JSON.stringify(WEEK)}\nFin.`;
    assert.deepEqual(importPayload.parse(raw), WEEK);
});

test('no confunde llaves dentro de strings', () => {
    const payload = { ...WEEK, week_ref: { ...WEEK.week_ref, notes: 'texto con { llave } y "comillas"' } };
    const raw = `Resultado: ${JSON.stringify(payload)}`;
    assert.deepEqual(importPayload.parse(raw), payload);
});

test('rechaza entrada vacía', () => {
    assert.throws(() => importPayload.parse('   '), /vacía|vacío/i);
});

test('rechaza JSON malformado sin objeto extraíble', () => {
    assert.throws(() => importPayload.parse('{esto no es json'), /JSON malformado/i);
});

test('rechaza arrays como payload', () => {
    assert.throws(() => importPayload.parse('[1,2,3]'), /objeto/i);
});

test('no extrae un objeto de dentro de un array', () => {
    assert.throws(() => importPayload.parse('[{"week_ref":{},"sessions":[]}]'), /objeto/i);
});

test('respeta el límite de tamaño', () => {
    assert.throws(() => importPayload.parse(`{"x":"${'a'.repeat(50)}"}`, { maxChars: 10 }), /tamaño|excede/i);
});

test('detecta semana, sesión y backup', () => {
    assert.equal(importPayload.detectType(WEEK), 'week');
    assert.equal(importPayload.detectType({ payload_type: 'session', session: { session_id: 's1' } }), 'session');
    assert.equal(importPayload.detectType({ payload_type: 'session', sessions: [{ session_id: 's1' }] }), 'session');
    assert.equal(importPayload.detectType({ backup_meta: {}, data: { weeks: {} } }), 'backup');
    assert.equal(importPayload.detectType({ weeks: {} }), 'backup');
    assert.equal(importPayload.detectType({ foo: 'bar' }), 'unknown');
});

test('assertType explica el tipo esperado', () => {
    assert.doesNotThrow(() => importPayload.assertType('week', 'week'));
    assert.throws(() => importPayload.assertType('backup', 'week'), /backup|semana/i);
    assert.throws(() => importPayload.assertType('session', 'week'), /día|sesión|semana/i);
    assert.throws(() => importPayload.assertType('unknown', 'week'), /no reconoce|desconoc/i);
});

console.log(`Parser de importación: ${passed}/13 superados`);

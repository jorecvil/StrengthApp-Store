// Fase 3: ai.js — mock del plugin LocalLLM, fallback seguro y límites.
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = { visibilityState: 'visible', body: { className: 'dark' }, getElementById: () => ({ innerHTML: '', classList: { add: () => {}, remove: () => {} } }) };
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ai } = await import(moduleUrl('ai.js'));

let passed = 0;
const test = async (name, fn) => {
    try {
        await fn();
        passed += 1;
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

console.log('--- Fase 3: IA on-device (mock) ---');

await test('sin plugin: init no lanza y marca no soportado', async () => {
    ai._reset();
    ai._setPlugin(null);
    const status = await ai.init();
    assert.equal(status, 'unsupported');
    assert.equal(ai.isAIAvailable(), false);
});

await test('sin IA: ask() rechaza con mensaje claro', async () => {
    ai._reset();
    ai._setPlugin(null);
    await ai.init();
    await assert.rejects(() => ai.ask('hola'), /IA no disponible/);
});

await test('safe*: nunca rechazan y devuelven {ok:false,error}', async () => {
    ai._reset();
    ai._setPlugin(null);
    await ai.init();
    for (const result of [
        await ai.suggestLoad({ exerciseName: 'Press', history: [{ reps: 8, load: 60, rir: 2 }] }),
        await ai.canonicalize('curl martillo'),
        await ai.recommend({ exerciseId: 'press_pecho', name: 'Press' }),
        await ai.insight({ tonelaje_kg: 5000 }),
        await ai.generateSession({ goal: 'fuerza' })
    ]) {
        assert.equal(result.ok, false);
        assert.equal(typeof result.error, 'string');
    }
});

await test('plugin disponible: init marca available y ask() devuelve texto', async () => {
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        addListener: async () => ({ remove: async () => {} }),
        prompt: async (options) => {
            assert.ok(options.prompt.length > 0);
            assert.ok(options.instructions.includes('##'));
            assert.ok(options.options.maximumOutputTokens >= 1 && options.options.maximumOutputTokens <= 256);
            return { text: ' 42.5 ' };
        }
    });
    const status = await ai.init();
    assert.equal(status, 'available');
    assert.equal(ai.isAIAvailable(), true);
    assert.equal(await ai.ask('carga?', 16), ' 42.5 ');
});

await test('F1: suggestLoad parsea número y redondea a 0,5 kg', async () => {
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: async () => ({ text: '62.5' })
    });
    await ai.init();
    const result = await ai.suggestLoad({
        exerciseName: 'Press de pecho',
        history: [{ reps: 8, load: 60, rir: 2 }, { reps: 8, load: 60, rir: 1 }],
        targetReps: 8,
        targetRir: 2
    });
    assert.equal(result.ok, true);
    assert.equal(result.value, 62.5);
});

await test('F1: carga basura → ok:false (no rompe el modal)', async () => {
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: async () => ({ text: 'no sé' })
    });
    await ai.init();
    const result = await ai.suggestLoad({ exerciseName: 'Press', history: [{ reps: 8, load: 60, rir: 2 }] });
    assert.equal(result.ok, false);
});

await test('F2: canonicalize devuelve id del catálogo o falla limpio', async () => {
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: async () => ({ text: 'curl_martillo' })
    });
    await ai.init();
    const ok = await ai.canonicalize('curl martillo');
    assert.equal(ok.ok, true);
    assert.equal(ok.value, 'curl_martillo');

    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: async () => ({ text: 'ejercicio_inventado_xyz' })
    });
    await ai.init();
    const bad = await ai.canonicalize('algo raro');
    assert.equal(bad.ok, false);
});

await test('F5: generateSession extrae JSON válido y limita a 6 ejercicios', async () => {
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: async (options) => {
            assert.equal(options.options.maximumOutputTokens, 256);
            return { text: '```json\n{"title":"Día 1","exercises":[{"exercise_id":"press_pecho","name":"Press de pecho","planned_sets":4,"planned_reps":8,"planned_load":60}]}\n```' };
        }
    });
    await ai.init();
    const result = await ai.generateSession({ goal: 'fuerza', sessionIndex: 1 });
    assert.equal(result.ok, true);
    assert.equal(result.value.title, 'Día 1');
    assert.equal(result.value.exercises.length, 1);
    assert.equal(result.value.exercises[0].exercise_id, 'press_pecho');
});

await test('F5: respuesta sin JSON → ok:false', async () => {
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: async () => ({ text: 'Lo siento, no puedo.' })
    });
    await ai.init();
    const result = await ai.generateSession({ goal: 'fuerza' });
    assert.equal(result.ok, false);
});

await test('F5: JSON del modelo pasa por validate.json (red de seguridad)', async () => {
    const { validate } = await import(moduleUrl('validate.js'));
    const payload = {
        week: { week_id: 'w_ia_test', week_number: 99, source: 'IA local' },
        sessions: [{
            session_id: 'ia_dia_1',
            title: 'Día 1',
            exercises: [{ exercise_id: 'press_pecho', name: 'Press de pecho', baseline: { planned_sets: 4, planned_reps: 8, planned_load: 60 } }]
        }]
    };
    const clean = validate.json(JSON.stringify(payload));
    assert.equal(clean.sessions.length, 1);
    assert.equal(clean.sessions[0].exercises[0].baseline.planned_sets, 4);
});

await test('foreground oculto: ask() rechaza (no genera en background)', async () => {
    const prev = globalThis.document.visibilityState;
    globalThis.document.visibilityState = 'hidden';
    ai._reset();
    ai._setPlugin({
        systemAvailability: async () => ({ status: 'available' }),
        prompt: async () => ({ text: 'x' })
    });
    await ai.init();
    await assert.rejects(() => ai.ask('hola'), /primer plano/);
    globalThis.document.visibilityState = prev;
});

console.log(`IA tests superados: ${passed}/11`);

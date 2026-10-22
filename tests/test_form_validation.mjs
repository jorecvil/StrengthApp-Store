import assert from 'node:assert/strict';

const storage = Object.create(null);
globalThis.localStorage = {
    getItem: (key) => Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null,
    setItem: (key, value) => { storage[key] = String(value); },
    removeItem: (key) => { delete storage[key]; }
};

const fields = { form_duration: { value: '' } };
globalThis.document = {
    body: { className: 'dark' },
    getElementById: (id) => fields[id] || { value: '' },
    querySelector: () => null,
    addEventListener: () => {}
};
globalThis.window = { matchMedia: () => ({ matches: true }) };

const moduleUrl = (file) => new URL(`../www/js/${file}`, import.meta.url).href;
const { ui } = await import(moduleUrl('ui.js'));
const { actions } = await import(moduleUrl('actions.js'));
const { logic } = await import(moduleUrl('logic.js'));
const { getState, setState } = await import(moduleUrl('data.js'));

const originalRender = ui.render;
const originalSubmit = actions.submitForm;
ui.render = async () => {};
let submitted = null;
actions.submitForm = async (formId, values) => { submitted = { formId, values }; };

const setForm = () => setState({
    ...getState(),
    view: 'session',
    modal: 'form',
    form: {
        formId: 'edit_session',
        title: 'Editar sesión',
        fields: [{
            name: 'duration', label: 'Duración (min)', type: 'number',
            min: 1, max: 600, required: true, value: '45'
        }]
    }
});

const test = async (name, fn) => {
    try {
        await fn();
        console.log(`  ✓ ${name}`);
    } catch (error) {
        console.error(`  ✗ ${name}: ${error.message}`);
        throw error;
    }
};

try {
    console.log('--- Validación numérica de formularios ---');

    await test('un número fuera de rango deja error inline y no envía', async () => {
        setForm();
        submitted = null;
        fields.form_duration.value = '0';
        await ui.submitForm();
        const state = getState();
        assert.match(state.form.errors.duration, /entre 1 y 600/);
        assert.equal(submitted, null);
    });

    await test('un número obligatorio vacío no cae al valor por defecto 45', async () => {
        setForm();
        submitted = null;
        fields.form_duration.value = '';
        await ui.submitForm();
        const state = getState();
        assert.ok(state.form.errors.duration, 'debe mostrar error de obligatorio');
        assert.equal(submitted, null);
    });

    await test('un número válido se convierte a number y se envía', async () => {
        setForm();
        submitted = null;
        fields.form_duration.value = '60';
        await ui.submitForm();
        assert.deepEqual(submitted, { formId: 'edit_session', values: { duration: 60 } });
    });

    await test('el formulario real de sesión exige duración y declara rango', async () => {
        const originalGetSession = logic.getSession;
        const originalOpenForm = ui.openForm;
        let opened = null;
        logic.getSession = async () => ({ title: 'Sesión', estimated_duration_min: 45 });
        ui.openForm = async (opts) => { opened = opts; };
        setState({ ...getState(), activeWeekId: 'w1', activeSessionId: 's1' });
        try {
            await actions.editSession();
        } finally {
            logic.getSession = originalGetSession;
            ui.openForm = originalOpenForm;
        }
        const field = opened.fields.find((item) => item.name === 'estimated_duration_min');
        assert.equal(field.required, true, 'la duración no puede quedar vacía sin aviso');
        assert.equal(field.min, 1);
        assert.equal(field.max, 600);
    });
} finally {
    ui.render = originalRender;
    actions.submitForm = originalSubmit;
}

console.log('Validación de formularios: OK');

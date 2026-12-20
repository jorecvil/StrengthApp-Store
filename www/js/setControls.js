import { utils } from './utils.js';

export function quickControls(previous) {
    const copy = previous?.reps > 0 && previous.load !== null && previous.load !== undefined && previous.load !== '';
    return `<div class="quick-sets">
        <button class="secondary" data-action="adjustSet" data-step="-1" aria-label="Restar una repetición">−1</button>
        <button class="secondary" data-action="adjustSet" data-step="1" aria-label="Sumar una repetición">+1</button>
        <button class="secondary" data-action="adjustSet" data-step="-1" data-weight="yes" aria-label="Restar peso">−</button>
        <select aria-label="Paso de carga" class="weight-step"><option value="1.25">1,25 kg</option><option value="2.5" selected>2,5 kg</option><option value="5">5 kg</option></select>
        <button class="secondary" data-action="adjustSet" data-step="1" data-weight="yes" aria-label="Sumar peso">+</button>
        ${copy ? `<button class="ghost small" data-action="copyPrevious" data-reps="${utils.esc(previous.reps)}" data-load="${utils.esc(previous.load)}">Repetir anterior</button>` : ''}
        <button class="ghost small" data-action="undoAdjustment" disabled>Deshacer</button>
    </div>`;
}

const edits = new WeakMap();

export function adjustSet(target) {
    const group = target.closest('.quick-sets');
    if (!group) return;
    const reps = document.getElementById('modal_reps');
    const load = document.getElementById('modal_load');
    const undo = group.querySelector('[data-action="undoAdjustment"]');
    const stack = edits.get(group) || [];
    const before = [reps.value, load.value];
    if (target === undo) {
        if (stack.length) [reps.value, load.value] = stack.pop();
    } else {
        if (target.dataset.action === 'copyPrevious') {
            reps.value = target.dataset.reps;
            load.value = target.dataset.load;
        } else {
            const weight = target.dataset.weight === 'yes';
            const field = weight ? load : reps;
            const value = utils.parseDecimal(field.value || '0');
            if (value === null) return;
            const step = weight ? Number(group.querySelector('.weight-step').value) : 1;
            const next = value + step * Number(target.dataset.step);
            field.value = String(weight ? Math.min(2000, Math.max(0, +next.toFixed(3))) : Math.min(200, Math.max(1, Math.round(next))));
        }
        if (reps.value !== before[0] || load.value !== before[1]) stack.push(before);
        edits.set(group, stack);
    }
    undo.disabled = !stack.length;
}

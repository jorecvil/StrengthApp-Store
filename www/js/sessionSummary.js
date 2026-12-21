import { healthSummary } from './health.js';
import { analytics } from './analytics.js';
import { utils } from './utils.js';
import { scheduling } from './scheduling.js';

const round = value => Math.round(value * 100) / 100;

function totals(session, catalogs) {
    const best = new Map();
    const byLoad = new Map();
    const keys = [];
    let volume = 0, sets = 0, reps = 0;
    for (const exercise of session.exercises || []) {
        const current = analytics.exerciseKey(exercise, catalogs);
        keys.push(current);
        for (const set of exercise.execution?.sets || []) {
            if (!(set.reps > 0)) continue;
            const key=set.variant ? (Object.hasOwn(catalogs?.library?.links || {},set.variant) ? catalogs.library.links[set.variant] : set.variant) : current;
            if (key!==current && !keys.includes(key)) keys.push(key);
            sets++;
            reps += Number(set.reps);
            if (!(set.load > 0)) continue;
            volume += set.load * set.reps;
            const loadKey = JSON.stringify([key, Number(set.load)]);
            const previous = byLoad.get(loadKey);
            if (!previous || set.reps > previous.reps) {
                byLoad.set(loadKey, { name: exercise.name, load: Number(set.load), reps: Number(set.reps) });
            }
            const item = best.get(key) || { name: exercise.name, load: 0, reps: 0 };
            if (set.load > item.load) {
                item.load = Number(set.load);
                item.reps = Number(set.reps);
            } else if (Number(set.load) === item.load) item.reps = Math.max(item.reps, Number(set.reps));
            best.set(key, item);
        }
    }
    return { best, byLoad, volume: round(volume), sets, reps, signature: JSON.stringify(keys.sort()) };
}

export function sessionSummary(db, weekId, sessionId) {
    const session = db.weeks[weekId]?.sessions.find(s => s.session_id === sessionId);
    if (session?.session_completion?.status !== 'completed') return null;
    const completion = session.session_completion;
    const end = Date.parse(completion.completed_at);
    const elapsed = end - Date.parse(completion.started_at);
    const current = totals(session, db.catalogs);
    const previousBest = new Map();
    const previousReps = new Map();
    let previous = null;
    for (const week of Object.values(db.weeks)) {
        for (const other of week.sessions || []) {
            const finished = other.session_completion;
            if (finished?.status !== 'completed') continue;
            const time = Date.parse(finished.completed_at);
            if (!(time < end)) continue;
            const past = totals(other, db.catalogs);
            if (past.signature === current.signature && past.sets && (!previous || time > previous.time)) {
                previous = { time, volume: past.volume, date: scheduling.localDay(finished.completed_at) };
            }
            for (const [key, item] of past.byLoad) {
                previousReps.set(key, Math.max(item.reps, previousReps.get(key) || 0));
            }
            for (const [key, best] of past.best) {
                const old = previousBest.get(key);
                if (!old || best.load > old.load || (best.load === old.load && best.reps > old.reps)) previousBest.set(key, best);
            }
        }
    }
    const records = [];
    for (const [key, best] of current.best) {
        const old = previousBest.get(key);
        if (!old) continue;
        if (best.load > old.load) records.push(`${best.name} · nueva carga máxima de ${best.load} kg`);
    }
    for (const [key, item] of current.byLoad) {
        if (previousReps.has(key) && item.reps > previousReps.get(key)) {
            records.push(`${item.name} · ${item.reps} reps con ${item.load} kg`);
        }
    }
    return {
        title: session.title || 'Entrenamiento', date: scheduling.localDay(completion.completed_at),
        duration: !(elapsed >= 0) ? 'Sin registrar' : elapsed < 60000 ? '< 1 min' : Math.round(elapsed / 60000) + ' min',
        sets: current.sets, reps: current.reps, volume: current.volume, records,
        comparison: previous?.volume && current.volume ? { date: previous.date, percent: round((current.volume / previous.volume - 1) * 100) } : null
    };
}

function lines(data) {
    const comparison = data.comparison;
    return [
        ['Duración', data.duration], ['Volumen externo', data.volume + ' kg'],
        ['Series registradas', data.sets], ['Repeticiones', data.reps],
        ...(comparison ? [['Volumen frente al ' + comparison.date, (comparison.percent > 0 ? '+' : '') + comparison.percent + ' %']] : [])
    ];
}

export function summaryHtml(data) {
    if (!data) return '<button data-action="goHome">Volver a Inicio</button>';
    return `<header><button class="ghost" data-action="backToSession">← Sesión</button><h3>Resumen</h3></header>
        <main class="container session-summary">
            <section class="training-today"><small>${utils.esc(data.date || '')}</small>
                <h2>¡Sesión completada!</h2><strong>${utils.esc(data.title)}</strong></section>
            <section class="card"><dl class="summary-values">${lines(data).map(([label, value]) =>
                `<div><dt>${utils.esc(label)}</dt><dd>${utils.esc(value)}</dd></div>`).join('')}</dl>
                ${data.comparison ? '<small>Comparación con la última sesión con los mismos ejercicios y máquinas.</small>' : ''}
            </section>
            ${data.records.length ? `<section class="card"><h3>Nuevos récords</h3>${data.records.map(item => `<p>${utils.esc(item)}</p>`).join('')}</section>` : ''}
            ${healthSummary()}
            <button class="primary w-full" data-action="shareSummary">Compartir imagen</button>
            <button class="secondary w-full mt-s" data-action="exportReport">Exportar informe JSON</button>
            <button class="ghost w-full mt-s" data-action="goHome">Volver al inicio</button>
        </main>`;
}

// Solo se dibujan las métricas visibles, nunca notas ni identificadores.
export async function shareSummary(data) {
    const canvas = document.createElement('canvas');
    const rows = data.monthly ? [['Sesiones',data.month],['Series',data.sets],['Volumen',data.volume+' kg']] : [...lines(data), ['Nuevos récords', data.records.length]];
    canvas.width = 1080;
    canvas.height = 420 + rows.length * 112;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#173d35';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    function write(text, y, size, color, right = false) {
        ctx.fillStyle = color;
        ctx.font = 'bold ' + size + 'px sans-serif';
        ctx.textAlign = right ? 'right' : 'left';
        ctx.fillText(text, right ? 1000 : 80, y, right ? 300 : size === 38 ? 610 : 920);
    }
    write('STRENGTH TRACKER', 95, 34, '#9de8bc');
    write(data.monthly?'Resumen mensual':'¡Sesión completada!', 205, 72, '#fff');
    write(data.title, 282, 46, '#dceae5');
    rows.forEach(([label, value], i) => {
        write(label, 410 + i * 112, 38, '#dceae5');
        write(String(value), 410 + i * 112, 45, '#fff', true);
    });
    write(data.date || '', canvas.height - 65, 34, '#9de8bc');
    const name = 'strength-' + (data.date || 'sesion') + '.png';
    if (window.Capacitor?.isNativePlatform?.()) {
        const { Filesystem, Share } = window.Capacitor.Plugins;
        const { uri } = await Filesystem.writeFile({ path: name, data: canvas.toDataURL('image/png').split(',')[1], directory: 'CACHE' });
        await Share.share({ title: 'Strength Tracker', files: [uri] });
        return;
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Imagen no disponible');
    const files = [new window.File([blob], name, { type: 'image/png' })];
    if (navigator.canShare?.({ files })) return navigator.share({ files });
    const link = document.createElement('a');
    link.download = name;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

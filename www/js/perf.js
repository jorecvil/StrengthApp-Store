/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE INSTRUMENTACIÓN DE RENDIMIENTO
 * [SEC-12] performance.mark/measure + estadísticas para npm run perf
 * ============================================================================
 */

const SAMPLE_LIMIT = 200;

const samples = {
    render: [],
    save: [],
    'analytics.observations': []
};

const starts = Object.create(null);
const supported = typeof performance !== 'undefined' && typeof performance.mark === 'function';

const record = (bucket, ms) => {
    const list = samples[bucket];
    if (!list) return;
    list.push(ms);
    if (list.length > SAMPLE_LIMIT) list.shift();
};

export const perf = {
    supported,
    begin: (name) => {
        if (!supported) return;
        const stamp = `${name}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
        starts[name] = stamp;
        try { performance.mark(stamp); } catch (_e) { /* noop */ }
    },
    end: (name) => {
        if (!supported) return;
        const startStamp = starts[name];
        if (!startStamp) return;
        delete starts[name];
        const endStamp = `${name}:end:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
        try {
            performance.mark(endStamp);
            const measure = performance.measure(name, startStamp, endStamp);
            record(name, measure.duration);
        } catch (_e) { /* noop */ }
    },
    time: (name, fn) => {
        if (!supported) return fn();
        const t0 = performance.now();
        try {
            return fn();
        } finally {
            record(name, performance.now() - t0);
        }
    },
    stats: (name) => {
        const list = samples[name] || [];
        if (!list.length) return { name, count: 0, avg: 0, p95: 0, min: 0, max: 0 };
        const sorted = [...list].sort((a, b) => a - b);
        const sum = sorted.reduce((acc, v) => acc + v, 0);
        const p95Index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
        return {
            name,
            count: sorted.length,
            avg: Math.round((sum / sorted.length) * 100) / 100,
            p95: Math.round(sorted[p95Index] * 100) / 100,
            min: Math.round(sorted[0] * 100) / 100,
            max: Math.round(sorted[sorted.length - 1] * 100) / 100
        };
    },
    all: () => Object.keys(samples).map(key => perf.stats(key)),
    reset: () => {
        Object.keys(samples).forEach(key => { samples[key].length = 0; });
        Object.keys(starts).forEach(key => { delete starts[key]; });
    },
    snapshot: () => ({
        samples: Object.fromEntries(Object.entries(samples).map(([k, v]) => [k, [...v]])),
        stats: perf.all()
    })
};

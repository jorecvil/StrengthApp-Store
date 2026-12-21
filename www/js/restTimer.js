/**
 * ============================================================================
 * STRENGTH TRACKER — TEMPORIZADOR DE DESCANSO
 * [SEC-13] Pausa entre series: presets, pausa, vibración y wake lock
 * ============================================================================
 */

import { wakeLock, REST_TIMER_KEY } from './config.js';

let intervalId = null;
const listeners = new Set();

const emptyState = () => ({ running: false, paused: false, duration: 0, remaining: 0, endsAt: 0 });
let timerState = emptyState();
// [AUD26-1/U-8] Sólo soltamos la referencia de Wake Lock si la tomamos:
// un stop() sin timer corriendo no debe decrementar la referencia de la
// sesión (antes el release incondicional podía apagar la pantalla a mitad
// del entreno).
let holdsWakeLock = false;

// [AUD26-1/U-8] Durabilidad del descanso: el estado {endsAt,duration,paused,
// remaining} vive en localStorage para que un cierre del proceso o una
// recarga no pierdan la cuenta atrás. Se rearma con restTimer.restore().
const persistTimer = () => {
    try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(REST_TIMER_KEY, JSON.stringify({
            endsAt: timerState.endsAt,
            duration: timerState.duration,
            paused: timerState.paused,
            remaining: timerState.remaining
        }));
    } catch (_e) { /* noop */ }
};

const clearPersistedTimer = () => {
    try {
        if (typeof localStorage === 'undefined') return;
        localStorage.removeItem(REST_TIMER_KEY);
    } catch (_e) { /* noop */ }
};

const emit = () => {
    const snapshot = { ...timerState };
    listeners.forEach((fn) => {
        try { fn(snapshot); } catch (_e) { /* noop */ }
    });
};

const vibrate = (pattern) => {
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch (_e) { /* noop */ }
};

const enabledKey='strength_rest_enabled';
export const restTimer = {
    enabled: () => {
        try { return localStorage.getItem(enabledKey)!=='off'; }
        catch { return true; }
    },
    setEnabled: enabled => {
        localStorage.setItem(enabledKey,enabled?'on':'off');
        if (!enabled) restTimer.stop();
    },
    get: () => ({ ...timerState }),
    subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
    },
    start: (seconds) => {
        restTimer.stop();
        if (!restTimer.enabled()) return;
        const duration = Math.max(10, Math.min(600, Number(seconds) || 90));
        timerState = {
            running: true,
            paused: false,
            duration,
            remaining: duration,
            endsAt: Date.now() + duration * 1000
        };
        persistTimer();
        wakeLock.request();
        holdsWakeLock = true;
        intervalId = setInterval(restTimer.tick, 250);
        emit();
    },
    pause: () => {
        if (!timerState.running || timerState.paused) return;
        timerState.remaining = Math.max(0, Math.ceil((timerState.endsAt - Date.now()) / 1000));
        timerState.paused = true;
        persistTimer();
        emit();
    },
    resume: () => {
        if (!timerState.running || !timerState.paused) return;
        timerState.paused = false;
        timerState.endsAt = Date.now() + timerState.remaining * 1000;
        persistTimer();
        emit();
    },
    toggle: () => {
        if (timerState.paused) restTimer.resume();
        else restTimer.pause();
    },
    stop: () => {
        if (intervalId) {
            clearInterval(intervalId);
            intervalId = null;
        }
        const wasRunning = timerState.running;
        timerState = emptyState();
        clearPersistedTimer();
        if (holdsWakeLock) {
            holdsWakeLock = false;
            wakeLock.release();
        }
        if (wasRunning) emit();
    },
    cancel: () => restTimer.stop(),
    // [AUD26-1/U-8] Rearme al arrancar: si quedó un descanso pendiente
    // (proceso muerto o recarga), se reanuda con el plazo persistido. Si el
    // plazo venció durante la ausencia, se limpia en silencio (sin vibrar:
    // el descanso terminó fuera de la app).
    restore: () => {
        if (!restTimer.enabled()) return restTimer.stop();
        if (timerState.running || intervalId) return;
        let raw = null;
        try {
            raw = typeof localStorage !== 'undefined' ? localStorage.getItem(REST_TIMER_KEY) : null;
        } catch (_e) { /* noop */ }
        if (!raw) return;
        clearPersistedTimer();
        let saved = null;
        try { saved = JSON.parse(raw); } catch (_e) { /* JSON corrupto: se descarta */ }
        if (!saved || typeof saved.endsAt !== 'number' || !Number.isFinite(saved.endsAt)) return;
        const duration = Math.max(10, Math.min(600, Number(saved.duration) || 90));
        if (saved.paused) {
            const remaining = Math.max(0, Math.floor(Number(saved.remaining) || 0));
            timerState = { running: true, paused: true, duration, remaining, endsAt: saved.endsAt };
        } else {
            const remaining = Math.max(0, Math.ceil((saved.endsAt - Date.now()) / 1000));
            if (remaining <= 0) return; // vencido durante la ausencia: limpio.
            timerState = { running: true, paused: false, duration, remaining, endsAt: saved.endsAt };
        }
        wakeLock.request();
        holdsWakeLock = true;
        intervalId = setInterval(restTimer.tick, 250);
        emit();
    },
    tick: () => {
        if (!timerState.running || timerState.paused) return;
        const remaining = Math.max(0, Math.ceil((timerState.endsAt - Date.now()) / 1000));
        if (remaining !== timerState.remaining) {
            timerState.remaining = remaining;
            emit();
        }
        if (remaining <= 0) restTimer.finish();
    },
    finish: () => {
        if (intervalId) {
            clearInterval(intervalId);
            intervalId = null;
        }
        timerState = { ...timerState, running: false, paused: false, remaining: 0, endsAt: 0 };
        clearPersistedTimer();
        if (holdsWakeLock) {
            holdsWakeLock = false;
            wakeLock.release();
        }
        vibrate([220, 90, 220]);
        emit();
    },
    format: (totalSeconds) => {
        const safe = Math.max(0, Math.floor(totalSeconds || 0));
        const m = Math.floor(safe / 60);
        const s = safe % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    },
    // FIX [H4]: `app.js` re-adquiere el Wake Lock al volver a primer plano
    // sólo si el temporizador sigue corriendo (incluye pausa).
    isActive: () => timerState.running
};

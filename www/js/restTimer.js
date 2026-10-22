/**
 * ============================================================================
 * STRENGTH TRACKER — TEMPORIZADOR DE DESCANSO
 * [SEC-13] Pausa entre series: presets, pausa, vibración y wake lock
 * ============================================================================
 */

import { wakeLock } from './config.js';

let intervalId = null;
const listeners = new Set();

const emptyState = () => ({ running: false, paused: false, duration: 0, remaining: 0, endsAt: 0 });
let timerState = emptyState();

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

export const restTimer = {
    get: () => ({ ...timerState }),
    subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
    },
    start: (seconds) => {
        restTimer.stop();
        const duration = Math.max(10, Math.min(600, Number(seconds) || 90));
        timerState = {
            running: true,
            paused: false,
            duration,
            remaining: duration,
            endsAt: Date.now() + duration * 1000
        };
        wakeLock.request();
        intervalId = setInterval(restTimer.tick, 250);
        emit();
    },
    pause: () => {
        if (!timerState.running || timerState.paused) return;
        timerState.remaining = Math.max(0, Math.ceil((timerState.endsAt - Date.now()) / 1000));
        timerState.paused = true;
        emit();
    },
    resume: () => {
        if (!timerState.running || !timerState.paused) return;
        timerState.paused = false;
        timerState.endsAt = Date.now() + timerState.remaining * 1000;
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
        wakeLock.release();
        if (wasRunning) emit();
    },
    cancel: () => restTimer.stop(),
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
        wakeLock.release();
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

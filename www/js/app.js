/**
 * ============================================================================
 * STRENGTH TRACKER — PUNTO DE ENTRADA PRINCIPAL
 * [SEC-11] Integración Nativa & Arranque
 * ============================================================================
 */

import { utils } from './utils.js';
import { initAppListeners } from './capacitor-adapter.js';
import { ui } from './ui.js';
import { APP_VERSION } from './config.js';
import { restTimer } from './restTimer.js';

/**
 * [D.1] El dispatcher lanza las acciones sin `await`, así que cualquier
 * promesa rechazada muere en silencio (el usuario pulsa y "no pasa nada").
 * Este handler global las hace visibles: log + toast, y evita que el modal
 * de IA se quede en "Generando…" si algo lanza fuera del flujo controlado.
 */
const setupRejectionHandler = () => {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    window.addEventListener('unhandledrejection', (event) => {
        const reason = event ? event.reason : null;
        const message = (reason && reason.message) || 'Error inesperado';
        console.error('Operación fallida:', reason);
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        Promise.all([
            import('./ui.js').catch(() => null),
            import('./data.js').catch(() => null)
        ]).then(([uiMod, dataMod]) => {
            if (uiMod && dataMod) {
                try {
                    const state = dataMod.getState();
                    if (state.aiOutput && state.aiOutput.loading) {
                        dataMod.setState({ ...state, aiOutput: { ...state.aiOutput, loading: false, text: '', error: message } });
                    }
                } catch (_e) { /* noop */ }
            }
            if (uiMod) {
                uiMod.ui.render();
                uiMod.ui.toast(`⚠️ ${message}`);
            }
        }).catch(() => { /* noop */ });
    });
};

export const init = async () => {
    setupRejectionHandler();
    try {
        await initAppListeners();
    } catch (error) {
        // El back handler nativo no puede impedir que la interfaz se inicie.
        console.error('No se pudo inicializar la integración nativa:', error);
    }
    utils.initTheme();
    // [AUD26-1/U-8] Durabilidad del descanso: rearmar cualquier timer
    // pendiente antes del primer render (proceso muerto o recarga de página).
    restTimer.restore();
    ui.bindDelegated();
    try {
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'hidden') utils.flushSave({ final: true });
                // FIX [H4]: la API suelta el cerrojo al ocultarse; re-adquirir
                // sólo si alguien mantiene aún referencia. [AUD26-1/U-8]
                // [REVISIÓN Chew 2026-12] El gate va sobre wakeLock.refs(),
                // no sobre el estado del timer: el cerrojo lo puede sostener
                // sólo la sesión (timer parado) y antes no se readquiría —
                // la pantalla podía apagarse a mitad del entreno.
                // `reacquire` no toca el recuento de referencias.
                else if (document.visibilityState === 'visible') {
                    import('./config.js').then(({ wakeLock }) => {
                        if (wakeLock.refs() > 0) return wakeLock.reacquire();
                        return null;
                    }).catch(() => { /* noop */ });
                }
            });
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            window.addEventListener('pagehide', () => utils.flushSave({ final: true }));
        }
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
            let startX = 0;
            let startY = 0;
            let tracking = false;
            const EDGE = 24;
            const THRESHOLD = 70;
            document.addEventListener('touchstart', (e) => {
                const t = e.touches[0];
                if (!t || t.clientX > EDGE) { tracking = false; return; }
                startX = t.clientX;
                startY = t.clientY;
                tracking = true;
            }, { passive: true });
            document.addEventListener('touchend', (e) => {
                if (!tracking) return;
                tracking = false;
                const t = e.changedTouches[0];
                if (!t) return;
                const dx = t.clientX - startX;
                const dy = Math.abs(t.clientY - startY);
                if (dx >= THRESHOLD && dy < 60) {
                    import('./actions.js').then(({ actions }) => actions.goBack()).catch(() => { /* noop */ });
                }
            }, { passive: true });
        }
    } catch (_e) { /* noop */ }
    await ui.render();
    try {
        const { ai } = await import('./ai.js');
        const status = await ai.init();
        if (status === 'available' || status === 'downloadable') ui.render();
    } catch (_e) { /* IA opcional: nunca bloquea el arranque */ }
    console.log(`%c Strength Tracker v${APP_VERSION}`, 'background: #10b981; color: white; padding: 4px 8px; border-radius: 4px; font-weight: bold;');
};

/**
 * [D.4] El arranque no está protegido: si `init()` rechaza, la pantalla
 * queda en blanco y el error solo vive en la consola. Se pinta un fallback
 * mínimo con opción de reintentar.
 */
const showBootError = (error) => {
    const message = (error && error.message) || String(error);
    console.error('Error fatal al arrancar la aplicación:', error);
    try {
        document.body.innerHTML = [
            '<div style="padding:24px;text-align:center;font-family:system-ui,sans-serif">',
            '<h1 style="margin:0 0 8px">⚠️</h1>',
            '<p style="margin:0 0 12px">No se pudo iniciar Strength Tracker.</p>',
            '<pre id="boot-error-detail" style="white-space:pre-wrap;text-align:left;font-size:12px;background:rgba(0,0,0,.06);padding:8px;border-radius:6px"></pre>',
            '<button type="button" id="boot-retry" style="margin-top:16px;padding:10px 20px">Reintentar</button>',
            '</div>'
        ].join('');
        document.getElementById('boot-error-detail').textContent = message;
        document.getElementById('boot-retry').addEventListener('click', () => { window.location.reload(); });
    } catch (_e) { /* noop */ }
};

init().catch(showBootError);

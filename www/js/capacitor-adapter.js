/**
 * ============================================================================
 * STRENGTH TRACKER — MÓDULO DE ADAPTADOR CAPACITOR
 * [SEC-11] Integración Nativa
 * ============================================================================
 */

export const initAppListeners = async () => {
    const appPlugin = window.Capacitor?.Plugins?.App;
    if (!appPlugin?.addListener) return;

    const { getState } = await import('./data.js');
    const { actions } = await import('./actions.js');

    await appPlugin.addListener('backButton', async () => {
        const picker = globalThis.document?.querySelector?.('dialog.catalog-dialog[open]');
        if (picker) return picker.close();
        const state = getState();
        if (state.modal === 'confirm') {
            const { ui } = await import('./ui.js');
            ui.resolveConfirm(false);
            return;
        }
        if (state.setModal || state.modal) {
            await actions.goBack();
            return;
        }
        if (state.view === 'home') {
            appPlugin.exitApp?.();
            return;
        }
        await actions.goBack();
    });
};

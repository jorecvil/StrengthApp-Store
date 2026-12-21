const items = [
    ['Inicio', 'goHome', ['home'], 'M3 10 12 3l9 7v11h-7v-7h-4v7H3Z'],
    ['Entrenar', 'openPlanes', ['planes', 'week', 'session', 'dayDetails', 'exercise', 'summary', 'week_result'], 'M2 10v4m3-8v12m3-9v6m0-3h8m0-3v6m3-9v12m3-8v4'],
    ['Progreso', 'openAnalytics', ['analytics', 'history', 'exercise_history'], 'M3 3v18h18M7 15l5-6 4 3 5-7'],
    ['Calendario', 'openCalendar', ['calendar'], 'M4 5h16v16H4ZM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2'],
    ['Ajustes', 'openSettings', ['settings', 'library'], 'M3 7h3m4 0h11M3 17h11m4 0h3M6 4h4v6H6ZM14 14h4v6h-4Z']
];

export function bottomNav(view) {
    return `<nav class="bottom-nav" aria-label="Navegación principal">${items.map(([label, action, views, path]) =>
        `<button data-action="${action}" ${views.includes(view) ? 'aria-current="page"' : ''}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${label}</button>`).join('')}</nav>`;
}

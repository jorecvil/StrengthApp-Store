# Fase A — Breakpoints adaptables (propuesta de diseño)

**Fecha:** 2026-12-05 · **Autor:** Herrero · **Estado:** IMPLEMENTADO (2026-12-05, `npm run verify` verde, comprobado en navegador a 375/900 px)
**Complementa:** [`AUDITORIA-TIER3-PLAY-2026-12.md`](AUDITORIA-TIER3-PLAY-2026-12.md)

## Objetivo

Dejar la app lista para plegable/tablet (sw ≥ 600 dp) sin romper la
experiencia de móvil: contenedor ancho + rejillas multi-columna. Cubre el
hueco 1 de la auditoría Tier 3 y deja la puerta abierta a Tier 2.

## Estado actual (verificado)

- `.container { max-width: 580px; margin: 0 auto; }` — en plegable desplegado
  o tablet el contenido queda en una columna estrecha centrada con márgenes
  muertos grandes.
- Único breakpoint: `@media (min-width: 641px)` (solo paddings).
- Home (`ui.renderHome`): 4 `nav-tile` apiladas como hijas directas de
  `.container` (Mis Planes, Historial, Análisis, Calendario), seguidas de
  `config-divider` y `.settings-grid` (2 columnas fijas).
- `.analytics-grid` ya es `auto-fit minmax(140px,1fr)` ✅ (responsive nativo).
- Calendario: rejilla de 7 columnas ✅.
- Filas de serie: `36px 1fr 1.6fr minmax(48px,auto)` (fix U-2 de hoy) — las
  columnas `1fr` se ensanchan solas con el contenedor, no hace falta tocarlo.

## Cambio propuesto (mínimo y quirúrgico)

### 1. CSS (`www/css/styles.css`) — añadir al final, sin tocar reglas existentes

```css
/* --- ADAPTATIVO (Tier 2/3): plegable desplegado / tablet / ventana desktop --- */
@media (min-width: 600px) {
    .container { max-width: 920px; }
    .nav-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .nav-tiles .nav-tile { margin-bottom: 0; }
    .settings-grid { grid-template-columns: repeat(3, 1fr); }
}

@media (min-width: 840px) {
    .container { max-width: 1100px; }
    .settings-grid { grid-template-columns: repeat(4, 1fr); }
}
```

### 2. JS (`www/js/ui.js`, `renderHome`) — envolver las 4 nav-tiles

Envolver los cuatro `<button class="nav-tile">` consecutivos en
`<div class="nav-tiles"> … </div>` (una sola apertura y cierre; nada más).
El `config-divider` y el resto quedan fuera de la rejilla.

**Alternativa sin tocar JS:** dejar las tiles apiladas y aplicar solo el
ensanche de `.container` y `.settings-grid` (opción mínima; pasa Tier 3 pero
el home queda menos aprovechado en horizontal).

### 3. Regenerar bundle

`npm run build` (esbuild) tras el cambio de `ui.js`; `www/css/styles.css` se
copia solo. **No** hacer `cap sync` manual (el guard `verifyNoWebSourceLeak`
A-3 lo vigila).

## Qué NO tocar

- El breakpoint de 641 px de paddings (los fixes U-5/U-6/U-7 de hoy dependen
  del layout actual en móvil).
- La 4ª columna de fila de serie `minmax(48px,auto)` (U-2).
- `viewport-fit=cover` e insets de safe-area.
- El presupuesto de bundle: el cambio es CSS + una envoltura de div, el gate
  de JS (276 KB min) no se ve afectado.

## Checklist de pruebas (Tier 3 + emuladores)

1. `npm run verify` verde (41 suites, incluida la de auditoría 2026-12).
2. Móvil 320 px de ancho: home, sesión y series sin desbordes ni solapes
   (regresión del cambio).
3. Emulador **Foldable 1:1** y **Foldable 4:3** (inner display, sw ≥ 600 dp):
   home en 2 columnas, sin letterboxing, sin scroll horizontal.
4. Rotación ↔ plegado ↔ resize con: scroll en Historial, sesión abierta,
   texto escrito en nota de serie → todo se conserva (el `configChanges` del
   manifiesto lo da estructuralmente; comprobar que el CSS reacciona).
5. Split-screen al ancho mínimo: filas de serie y tablas legibles.
6. Teclado externo: escribir en campos de ejercicio/nota sin relanzar.
7. Ratón/trackpad: click en tiles, ✔ de serie, scroll vertical y horizontal.

## Notas

- Los emuladores plegables 1:1 y 4:3 también sirven para las **capturas de
  plegable** que Play exigirá en abril 2027 (hueco 3 de la auditoría):
  aprovechar la sesión de pruebas para capturar.
- Bump targetSdk 37 (hueco 2): tarea aparte, cuando salga Android 17.

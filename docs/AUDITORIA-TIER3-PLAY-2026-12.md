# Auditoría Tier 3 / Google Play — StrengthApp-Store

**Fecha:** 2026-12-05 · **Autor:** Herrero (perfil herrero, La Forja)
**Alcance:** lado Android vs nuevos estándares de calidad adaptable de Google Play
(blog oficial 2026-11-18 + *adaptive app quality guidelines* Tier 3).
**Modo:** solo lectura — no se ha modificado código de la app.

## Veredicto

La app **ya cumple la línea base Tier 3** por diseño de manifiesto y ciclo de
vida. Loshuecos reales son: layout adaptable (Territorio Tier 2), targetSdk
37 (agosto 2027), capturas de plegable (abril 2027) y QA en dispositivo.

## Lo que ya cumple (verificado el 2026-12-05)

| # | Requisito Tier 3 | Estado | Evidencia |
|---|---|---|---|
| 1 | Sin letterboxing ni modo compatibilidad | ✅ | Sin `supports-screens`, sin `resizeableActivity="false"`, targetSdk 36 |
| 2 | Todas las orientaciones soportadas | ✅ | Sin `android:screenOrientation` en el manifiesto |
| 3 | Estado conservado en rotación/plegado/resize | ✅ (estructural) | `configChanges` incluye `orientation\|screenSize\|screenLayout\|smallestScreenSize\|density`: la Activity NO se recrea, el WebView sobrevive → estado en memoria + localStorage persisten. El CSS debe reaccionar al resize (ver hueco 1) |
| 4 | Combinaciones de cambios de configuración | ✅ | Mismo mecanismo que (3) |
| 5 | Multi-ventana funcional | ✅ (verificar en dispositivo) | Capacitor 8 `BridgeActivity` estándar, `launchMode="singleTask"`, sin bloqueos de resize |
| 6 | Multi-resume | ✅ (sin recursos exclusivos) | La app no usa cámara ni micro (sin permiso CAMERA; sin capture en JS) |
| 7 | Preview de cámara / media projection | N/A | La app no los usa |
| 8 | Teclado externo | ✅ (verificar) | Inputs WebView estándar, sin handlers de tecla que bloqueeen |
| 9 | Ratón/trackpad básico | ✅ (verificar) | Click/selección/scroll nativos de WebView |
| 10 | Lápiz óptico | ✅ | Automático (= touch), no bloqueado |
| 11 | Teclado no tapa UI / safe areas | ✅ | `windowSoftInputMode="adjustResize"` + `viewport-fit=cover` + insets (fixes U-5/U-6/U-7 de hoy) |

## Huecos detectados

1. **Layout adaptable (riesgo Tier 2).** Solo hay UN breakpoint:
   `@media (min-width: 641px)` (styles.css:179). En plegable desplegado o
   tablet (sw ≥ 600 dp) la UI se estira a ancho completo. Tier 3 se aprueba
   (no hay letterboxing), pero Tier 2 (multi-panel, sin estiramientos)
   suspendería, y Google elevará el listón progresivamente (badges/spotlight
   para quien vaya por delante).
   → Añadir breakpoints ≥600 dp y ≥840 dp con layouts de dos columnas
   (listado semana/sesión, agenda, calendario).
2. **targetSdk 36 → 37 (Android 17).** Obligatorio para apps nuevas y
   updates desde **agosto 2027**.
   → Subir `variables.gradle` + `androidx.webkit` cuando salga Android 17;
   anotar como tarea con fecha.
3. **3 capturas de plegable (abril 2027).** La ficha tiene 7 capturas de
   móvil (1080×2340, generadas con Chrome headless). Desde abril 2027 Play
   exige 3 capturas dedicadas de plegable además de las 2 de móvil.
   → Capturar en emuladores plegables (inner 1:1 y 4:3); Play Console
   acepta capturas de emulador (guía oficial con Android CLI).
4. **QA en dispositivo** (ya pendiente en status.md).
   → Ampliar la checklist con: rotación/plegado/resize conservando scroll,
   texto y sesión abierta; split-screen; teclado externo; ratón.

## Plan propuesto

- **Fase A** — Breakpoints adaptables (CSS + mínimo JS) y prueba en
  emuladores plegables (1:1 y 4:3, sw ≥ 600 dp).
- **Fase B** — Capturas de plegable para la ficha de Play.
- **Fase C** — Bump targetSdk 37 cuando salga Android 17 (seguimiento).
- **Fase D** — Integrar la checklist Tier 3 en la sección QA de status.md.

## Referencias

- Blog: developer.android.com/blog/posts/google-play-adaptive-quality-standards
- Tier 3: developer.android.com/docs/quality-guidelines/adaptive-app-quality/tier-3
- Skill de casa: `android-play-adaptive-quality` (perfil herrero)

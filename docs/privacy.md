---
layout: default
title: "Strength Tracker - Política de Privacidad"
---

# Política de Privacidad — Strength Tracker

**Última actualización:** 2026-08-16

## Resumen
Strength Tracker es una aplicación **offline-first** de gestión de entrenamientos de gimnasio. **No recopila, almacena ni transmite ningún dato personal.**

## Datos que maneja la aplicación
- **Datos de entrenamiento** (semanas, sesiones, ejercicios, series, cargas, repeticiones, valoraciones RIR/RPE y notas).
- Estos datos se generan y se almacenan **exclusivamente en tu dispositivo** (almacenamiento local del navegador/IndexedDB del sistema).

## No recopilamos
- **No** recopilamos datos personales (nombre, email, teléfono, ubicación).
- **No** usamos analítica de terceros, publicidad ni cookies de seguimiento.
- **No** transmitimos datos a ningún servidor. La aplicación funciona 100% sin conexión.
- **No** tenemos cuentas de usuario ni inicio de sesión.

## Almacenamiento y exportación
- Toda la información vive en tu dispositivo.
- La aplicación permite **exportar** tus datos como archivos JSON y **respaldar** copias en tu dispositivo, acción que realizas tú de forma voluntaria.
- En Android está activada la copia automática del sistema (`allowBackup`): la copia de seguridad en la nube de tu dispositivo puede incluir los datos locales de la app — tu entrenamiento y preferencias, que viven en el almacenamiento del WebView —; las cachés quedan excluidas mediante `dataExtractionRules`. Este comportamiento está declarado en el formulario de seguridad de datos de Play Console. Puedes desactivarla desde los ajustes de copia de tu dispositivo.
- Si desinstalas la aplicación o borras los datos de la app, la información se elimina de forma permanente (salvo que el sistema la conserve en su copia de seguridad).

## IA en el dispositivo (opcional)
- Opcionalmente, en dispositivos compatibles, la app puede usar el modelo de IA del sistema (Gemini Nano) para sugerencias locales.
- Estas operaciones se ejecutan **sin conexión** y sus datos no se transmiten por la red (AICore: Private Compute Core, sin logs de prompts).
- Los prompts y las respuestas generadas **no abandonan tu dispositivo** y no se guardan en ningún servidor de la app.
- Si el dispositivo no es compatible, la función de IA queda desactivada y la app sigue funcionando igual, sin cambios.

## Permisos
- La aplicación solicita únicamente el permiso de **Internet**, utilizado para el correcto funcionamiento del WebView (no se realizan comunicaciones de red en funcionamiento normal).
- Puede solicitar acceso al sistema de archivos únicamente cuando **tú** eliges importar/exportar tus datos desde una carpeta.

## Seguridad
- Al no existir transmisión de datos, no hay superficie de exposición externa.
- No se requiere ninguna contraseña porque no existe cuenta.

## Contacto
Si tienes preguntas sobre esta política, contacta con el desarrollador a través del email publicado en la ficha de Google Play.

## Cambios
Si esta política cambiara, se publicará una versión actualizada en esta misma página, indicando la nueva fecha de vigencia.

---

*Strength Tracker v1.1.0 — Offline-first strength training tracker.*
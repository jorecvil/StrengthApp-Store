---
layout: default
title: "Strength Tracker - Política de Privacidad"
---

# Política de Privacidad — Strength Tracker

**Última actualización:** 2026-12-26

## Resumen
Strength Tracker es una aplicación **offline-first** de gestión de entrenamientos de gimnasio. El desarrollador no recibe tus datos de entrenamiento. Puedes guardar archivos mediante el proveedor que elijas.

## Datos que maneja la aplicación
- **Datos de entrenamiento** (semanas, sesiones, ejercicios, series, cargas, repeticiones, valoraciones RIR/RPE y notas).
- Estos datos se generan y se almacenan en tu dispositivo de forma predeterminada (almacenamiento local del navegador/IndexedDB del sistema).

## No recopilamos
- **No** recopilamos datos personales (nombre, email, teléfono, ubicación).
- **No** usamos analítica de terceros, publicidad ni cookies de seguimiento.
- Puedes registrar y consultar entrenamientos sin conexión. Si eliges Drive, el proveedor necesita conexión para intercambiar archivos.
- **No** tenemos cuentas de usuario ni inicio de sesión.

## Almacenamiento y exportación
- El historial principal se guarda en tu dispositivo.
- La aplicación permite **exportar** tus datos como archivos JSON y **respaldar** copias en tu dispositivo, acción que realizas tú de forma voluntaria.
- En Android está activada la copia automática del sistema (`allowBackup`): la copia de seguridad en la nube de tu dispositivo puede incluir los datos locales de la app — tu entrenamiento y preferencias, que viven en el almacenamiento del WebView —; las cachés quedan excluidas mediante `dataExtractionRules`. Este comportamiento está declarado en el formulario de seguridad de datos de Play Console. Puedes desactivarla desde los ajustes de copia de tu dispositivo.
- Si desinstalas la aplicación o borras los datos de la app, la información se elimina de forma permanente (salvo que el sistema la conserve en su copia de seguridad).

## Biblioteca e informes semanales

La aplicación guarda en el dispositivo los ejercicios, los equipos, los gimnasios y las metas. Puedes exportar la biblioteca o compartir un catálogo y un informe semanal. Las notas personales quedan excluidas del informe salvo que actives su inclusión. Revisa el contenido antes de compartirlo.

La aplicación ya no utiliza Gemini Nano. Si decides copiar o enviar un archivo a un asistente externo, el proveedor tratará los datos que compartas según su política de privacidad.

## Fotos y copias de seguridad desde la versión 1.4.0

Si añades una foto a una máquina, la aplicación almacena una versión comprimida en el dispositivo. Las exportaciones JSON, incluido el contenido para ChatGPT, excluyen las fotos.

Las copias programadas se crean en el dispositivo al abrir la aplicación. La copia completa que exportas manualmente contiene el historial, las notas, la biblioteca y las metas. En Android puedes seleccionar una ubicación local o un proveedor como Google Drive mediante el selector de documentos. Si eliges Drive, Google recibe el archivo en la cuenta seleccionada. La aplicación no solicita acceso general a tu Drive.

## Sincronización opcional desde la versión 1.5.0

En Android puedes crear un archivo de intercambio y autorizar la lectura del archivo de otro dispositivo desde Backups. La aplicación conserva el acceso a los documentos seleccionados e intenta actualizar los datos al abrir, al finalizar una sesión o al recuperar la conexión en Inicio. Puedes iniciar el intercambio manualmente.

Los archivos JSON contienen sesiones, notas, temporadas, biblioteca, ajustes de máquinas y metas por ejercicio. El perfil deportivo para ChatGPT, las fotos y los objetivos locales de constancia quedan fuera. El dispositivo conserva una copia del último estado recibido para detectar cambios. Si desconectas la función, se libera el acceso concedido y se elimina esa referencia local. Los archivos externos siguen en la ubicación elegida hasta que tú los elimines.

Usa una carpeta privada. Quien tenga acceso a los archivos podrá leerlos. Si eliges Google Drive, el almacenamiento y la transferencia dependen del servicio de Google. Al compartir resultados con un asistente externo puedes añadir tu perfil deportivo de forma explícita.

## Pulsómetro Bluetooth opcional

En Ajustes → Pulsómetro puedes buscar dispositivos cercanos y seleccionar un sensor. Android 12 o posterior solicita permisos de búsqueda y conexión Bluetooth. Android 9 a 11 requiere permiso de ubicación para detectar dispositivos Bluetooth. La aplicación no determina tu posición. Durante la búsqueda muestra los nombres e identificadores de los dispositivos detectados. Conserva el nombre y la dirección Bluetooth del sensor que elijas para volver a conectarlo.

Al seleccionar un sensor se activa la lectura de la frecuencia cardíaca durante el entrenamiento. Guardamos en el dispositivo las pulsaciones, los tiempos y su asociación a ejercicios y series para mostrar gráficas, recuperación y comparaciones. La captura se detiene al salir de las vistas de entrenamiento o finalizar la sesión. Puedes entrenar sin usar esta función.

La gráfica y las muestras individuales se almacenan aparte y se excluyen de las copias. La sincronización automática, la copia del sistema Android y Health Connect excluyen las pulsaciones.

Desde la versión 1.7.2 puedes activar en Copias de seguridad la inclusión de resúmenes de pulso al guardar o descargar archivos JSON. Está desactivada inicialmente. Incluye medias y máximos por sesión y ejercicio, pulso al registrar cada serie, máximo estimado y recuperación. Si eliges Drive u otro proveedor, el archivo se guarda en el destino que indiques. Quien tenga acceso al archivo podrá leer estos datos. Puedes restaurarlos en otro Android. Desactivar la opción o borrar los datos locales no elimina los archivos ya exportados.

El desarrollador no recibe estos datos. En Ajustes → Pulsómetro puedes desvincular el dispositivo para eliminar su identificación y detener la captura automática. Las mediciones se conservan hasta que uses Borrar historial de pulsaciones, borres los datos locales de la aplicación o la desinstales.

## Health Connect en Android

Con tu permiso de escritura, Strength Tracker guarda en Health Connect cada sesión que elijas desde el resumen para que puedas consultarla junto con tu actividad física. En Ajustes puedes activar el envío automático de las próximas sesiones que finalices en este dispositivo. Está desactivado inicialmente.

Se guarda el tipo de actividad (entrenamiento de fuerza), el inicio y el fin, junto con un identificador técnico para evitar duplicados. No se incluyen cargas, repeticiones, notas, fotos ni tu perfil. Strength Tracker no lee registros de Health Connect. El desarrollador no recibe estos datos.

Puedes detener el envío o retirar el permiso en Ajustes. Los registros ya enviados se conservan en Health Connect, donde puedes eliminarlos y controlar qué otras aplicaciones tienen acceso.

## Permisos y visibilidad

- El selector de documentos da acceso a los archivos que eliges. Android gestiona el proveedor de almacenamiento.
- Puedes activar las notificaciones para ver el tiempo de descanso. El dispositivo puede vibrar al terminar.
- El widget opcional muestra el título de la sesión en la pantalla de inicio. Ten en cuenta quién puede verlo.

## Contacto
Si tienes preguntas sobre esta política, contacta con el desarrollador a través del email publicado en la ficha de Google Play.

## Cambios
Si esta política cambiara, se publicará una versión actualizada en esta misma página, indicando la nueva fecha de vigencia.

---

*Strength Tracker v1.7.0 — Offline-first strength training tracker.*
# Strength Tracker 1.4.0 · Del entrenamiento al siguiente plan

**Estado a 20 de diciembre de 2026.** Bloques 1 a 5 implementados sobre 1.3.0. El bloque 6 se reserva para una entrega posterior. Las copias a Drive se guardan desde el selector de documentos de Android. Falta validar en dos dispositivos reales la actualización, la transferencia del archivo y su recuperación. La [guía de uso](README.md) explica las opciones de la nueva versión.

## Orden de entrega propuesto

| Orden | Punto | Resultado que se podrá probar |
| --- | --- | --- |
| 1 | 4 · Próxima semana | Copiar en un toque las instrucciones y los datos elegidos para ChatGPT |
| 2 | 2 · Entrenamiento | Registrar una serie consultando la anterior sin salir de la pantalla |
| 3 | 1 · Estadísticas | Entender qué se completó y cómo cambió el esfuerzo |
| 4 | 3 · Biblioteca | Resolver una equivalencia una vez y reutilizarla en otros planes |
| 5 | 5 · Recuperación | Deshacer una importación y trasladar una copia a Google Drive |
| 6 | Sincronización opcional | Probar dos Android con la misma cuenta en una entrega posterior |

## 1. Preparar la próxima semana

Partir de [Revisar semana](www/js/weekResult.js). Añadir **Preparar próxima semana** con vista previa editable de las instrucciones, selección de gimnasio y dos acciones, **Copiar todo** y **Guardar archivo**.

- Incluir la semana elegida, su progresión, las diferencias entre plan y ejecución y el catálogo compacto. Ofrecer hasta tres semanas anteriores resumidas por variante. Dejar las notas y el historial adicional desactivados de inicio.
- Pedir un JSON de plan con identificador de semana nuevo y los mismos identificadores de ejercicios y equipos. Distinguir series omitidas, pendientes y adicionales. No enviar datos automáticamente.
- Mantener separados el informe de resultados y el plan importable. Si se deniega el portapapeles, permitir seleccionar el texto o guardar el archivo.

**Prueba de aceptación.** Con una semana parcial y dos gimnasios, comprobar que solo se incluye el material elegido y que las notas privadas quedan fuera. Importar la respuesta de ejemplo, verificar cargas, repeticiones y RIR por serie y comprobar que la semana previa permanece intacta.

## 2. Entrenar con menos pulsaciones

- Añadir un modo gimnasio opcional con controles grandes. Mostrar el objetivo y la última serie comparable de la misma variante con fecha, carga, repeticiones y RIR. Si falta historial, indicarlo.
- El [guardado actual](www/js/actions.js) inicia 90 segundos de descanso. Permitir desactivarlo o cambiar su duración por defecto y por ejercicio. Reutilizar el [temporizador](www/js/restTimer.js). Editar una serie anterior no debe reiniciarlo.
- Ofrecer **Cambiar equipo** desde la sesión con el material del gimnasio. Mantener el equipo previsto y las series ya registradas con su equipo real. Si cambia la variante, evitar comparar kilos directamente.

**Prueba de aceptación.** En una pantalla de 360 px, registrar dos series, corregir la primera, cambiar de equipo y reabrir la sesión. Verificar los datos de cada serie, el tiempo restante y la legibilidad en ambos temas.

## 3. Estadísticas que expliquen la semana

Ampliar [Progreso](www/js/progress.js) y [Análisis](www/js/analytics.js) con un resumen semanal que permita abrir los ejercicios de origen.

- **Cumplimiento.** Dividir series previstas registradas entre series previstas. Mostrar las adicionales aparte. Con ocho previstas, seis realizadas y dos extra, mostrar 75 %. Sin plan, mostrar solo actividad.
- **Comparación semanal.** Comparar semanas completas o el mismo tramo de una semana en curso. Mostrar series y volumen por grupo muscular principal, con una categoría sin clasificar. Las series con peso corporal cuentan aunque la carga externa sea cero.
- **Esfuerzo.** Comparar RIR real y objetivo solo en series con ambos datos y variante comparable. Mostrar cuántas se pudieron comparar. Tratar un RIR abierto como límite, sin convertirlo en valor exacto.
- **Posible estancamiento.** Como criterio inicial, señalar cuatro sesiones completadas de la misma variante sin mejora en repeticiones a igual carga y esfuerzo comparable. Mostrar las series que motivan el aviso y permitir descartarlo. Nunca cambiar la progresión automáticamente.

**Prueba de aceptación.** Cubrir una semana manual, una incompleta, un cambio de máquina, un RIR de cero y datos ausentes. Los recuentos deben coincidir con el informe exportado.

## 4. Ampliar la biblioteca sin multiplicar duplicados

**Selector de máquinas.** Selector con búsqueda y filas de varias líneas al agrupar variantes, vincular referencias importadas y elegir máquina en una sesión. El nombre tiene prioridad visual sobre el identificador. Al agrupar se muestran primero las variantes del mismo ejercicio, con el número de sesiones y una confirmación antes de guardar. Pendiente de prueba en Android real.

- En la [importación](www/js/libraryExchange.js), ofrecer **Recordar equivalencia** al vincular un nombre desconocido. Guardar la decisión solo al confirmar la importación. Permitir consultarla y eliminarla desde la ficha.
- Sugerir coincidencias por nombre, alias, fabricante y modelo. Ante dos candidatos, pedir una elección. Conservar la agrupación reversible de historiales.
- Filtrar alternativas por patrón de movimiento y material del gimnasio. Mostrar por qué se propone cada opción y exigir selección manual.
- Permitir una foto local comprimida por máquina. Guardarla fuera del JSON principal, poder reemplazarla o borrarla e indicar si queda fuera de una copia. Excluir las fotos del contenido para ChatGPT.

**Prueba de aceptación.** Importar dos semanas con el mismo alias, revocar la asociación y volver a importar. Comprobar que una coincidencia ambigua nunca fusiona dos máquinas y que cancelar deja la biblioteca intacta.

## 5. Recuperar datos y guardarlos en Google Drive

La 1.3.0 ya mantiene hasta diez [copias locales](www/js/backup.js) y permite restaurarlas. Mejorar ese flujo antes de automatizar transferencias.

1. Mostrar fecha, motivo y número de sesiones por copia. Ofrecer una copia diaria o semanal al abrir la app si ha vencido el intervalo y hay cambios.
2. Antes de importar, verificar que se ha escrito una copia recuperable. Ofrecer **Deshacer importación** con vista previa. Si hubo entrenamientos posteriores, mostrar las diferencias y evitar reemplazarlos silenciosamente.
3. En Android, añadir **Guardar copia en Drive** y **Restaurar desde archivo** mediante el [selector de documentos del sistema](https://developer.android.com/training/data-storage/shared/documents-files). El usuario elige Drive si aparece entre sus proveedores, o una carpeta local. Usar archivos fechados e indicar qué incluyen, especialmente las notas personales.
4. Validar formato, tamaño e integridad antes de restaurar. Comprobar que una copia generada por la app se puede volver a importar dentro de los límites admitidos. Conservar la copia local si la operación se cancela o falla.

**Prueba de aceptación.** Guardar una copia en Drive y recuperarla en otro Android. Comparar sesiones, biblioteca, gimnasios, metas y variantes. Probar también un archivo corrupto, falta de espacio y cancelación. Este paso permite trasladar datos manualmente.

## 6. Sincronizar dos dispositivos · propuesta para 1.5.0

**Objetivo.** Registrar un entrenamiento sin cobertura en el móvil y verlo después en una tableta sin gestionar archivos. La sincronización será opcional y estará desactivada inicialmente.

- **Conexión.** Configurar Drive API y el cliente OAuth de Android para la firma distribuida por Google Play. Solicitar [autorización de Google](https://developer.android.com/identity/authorization) al activar la función. Limitar el permiso a [drive.appdata](https://developers.google.com/workspace/drive/api/guides/appdata), el espacio oculto de la aplicación. Mantener la exportación manual para disponer de una copia visible e independiente.
- **Alcance.** Incluir semanas, sesiones, series, notas de entrenamiento, temporadas, biblioteca y metas. Excluir fotos, credenciales y preferencias propias del dispositivo. Explicar el alcance antes de conectar y revisar la política de privacidad y las declaraciones de Google Play antes de distribuir.
- **Primera conexión.** Mostrar la cuenta y resumir los datos locales y remotos. Crear una copia local antes de combinar. Una instalación vacía nunca debe sobrescribir el historial remoto.
- **Cambios.** Usar identificadores estables, revisiones y marcas de borrado. Comparar con la última versión común. Combinar cambios independientes y presentar ambas versiones si dos dispositivos modificaron la misma serie. Conservar ambas hasta resolver el conflicto. Verificar que repetir una operación no duplica datos.
- **Uso diario.** Guardar primero en el dispositivo. Sincronizar al abrir y al finalizar una sesión, con reintentos al recuperar conexión. Mostrar última sincronización correcta, cambios pendientes, conflictos y **Sincronizar ahora**.
- **Desconexión.** Separar desconectar la cuenta de eliminar datos remotos. Conservar los entrenamientos locales y evitar enviar cambios de una cuenta a otra.

**Prueba de aceptación.** Con dos dispositivos, editar sesiones distintas sin conexión y luego la misma serie en ambos. Reconectar en orden inverso, resolver el conflicto y comprobar que ambos muestran el mismo historial. Repetir con conexión interrumpida, permiso revocado y cuenta distinta.

## Cierre de la versión 1.4.0

- Ejecutar lint, pruebas automatizadas y compilación Android. Añadir pruebas de ida y vuelta del plan, cálculo de métricas, alias y recuperación.
- Actualizar desde 1.3.0 con historial en un Android real. Probar una sesión sin red y restaurar una copia en un segundo dispositivo.
- Registrar incidencias y validar los cinco primeros bloques antes de publicar en prueba interna. La sincronización automática tendrá pruebas y publicación propias.

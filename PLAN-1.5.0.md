# Strength Tracker 1.5.0 · Seguimiento y entrenamiento personalizado

Partimos de la prueba interna 1.4.0. El registro seguirá funcionando sin cobertura. La distribución será exclusivamente para el canal interno.

## Orden de trabajo y criterios de aceptación

1. **Mapa muscular.** Dibujar vistas anterior y posterior seleccionables en Mi progreso. Contar series con repeticiones, incluso a 0 kg, por grupo principal. Mostrar el último entrenamiento, la semana anterior y detalle por ejercicio. El color describe actividad, no recuperación fisiológica.
2. **Mi gimnasio.** Guardar incremento, asiento, respaldo, agarre y equipo equivalente en la ficha. Mostrar foto y configuración al elegir equipo. El cambio de máquina exige una elección y conserva el historial separado.
3. **Drive en Android.** Usar el selector de documentos y permisos persistentes para dos archivos, uno por dispositivo. Cada Android escribe solo su propio archivo y lee el otro. Activación explícita desde Backups. Intentar al abrir, al finalizar y a petición. Conservar cambios sin red, validar la copia entrante, no propagar borrados automáticamente y pedir revisión si hay versiones incompatibles. Mantener la exportación manual. Probar con dos móviles antes de ampliar el canal.
4. **Progreso.** Incorporar ventanas de 4, 8 y 12 semanas, récords por repeticiones y comparativa entre temporadas. Mantener el aviso de estancamiento existente.
5. **Registro rápido.** Añadir guardado del objetivo en un toque, duración en curso, vista sencilla, grupos de superserie y series descendentes. Respetar sesiones cerradas, temporizador, vibración y correcciones.
6. **Próximo plan.** Añadir objetivo, días disponibles, minutos y preferencias al archivo de ChatGPT, con inclusión opcional. Conservar material, notas e historial seleccionables.
7. **Constancia.** Mostrar calendario de actividad y meta de sesiones mensual y trimestral. Exportar resumen mensual como imagen.
8. **Android.** Acceso desde widget y cuenta atrás en notificaciones opcionales. Health Connect y Wear OS quedan como integraciones futuras independientes, con pruebas específicas de permisos y dispositivos.

## Validación y entrega

- Automatizar cálculos, conservación de datos y casos de sincronización. Revisar la interfaz en pantalla estrecha y las rutas sin datos.
- Compilar, verificar firma y versión 10500. Publicar para testers internos y comprobar el estado de Play Console.
- En Android real comprobar actualización sobre 1.4.0, permiso de archivos, ausencia de red, conflicto entre dos dispositivos, widget y notificaciones. No comunicar como probadas las rutas pendientes.

## Resultado de la entrega

Google Play Console confirmó la versión 10500 (1.5.0) disponible en prueba interna el 20 de diciembre de 2026 a las 22:18. Pasaron 49 pruebas automatizadas y la revisión móvil en navegador del mapa, el registro rápido y la serie descendente. Se verificaron firma y contenido del AAB.

La sincronización se probó con un proveedor simulado. Falta validar en Android real los permisos persistentes, Drive con dos dispositivos, el widget y las notificaciones. La [guía de configuración](README.md) describe la vinculación y las limitaciones.

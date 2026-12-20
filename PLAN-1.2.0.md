# Strength Tracker · Plan de mejora 1.2.0

El objetivo es reducir el tiempo entre abrir la app y entrenar, entender el progreso de un vistazo y registrar series sin depender del teclado. Se conserva el funcionamiento sin conexión, la identidad visual y el formato de los datos. Este documento describe el trabajo previsto, no una publicación en Google Play.

## 1. Inicio centrado en el entrenamiento

- Dar prioridad a la sesión en curso más reciente y después a la primera pendiente de hoy. Si no hay cita, ofrecer planes o creación de semana. Abrir la sesión correcta incluso si se repite su identificador en otra semana.
- Mostrar el cumplimiento de lo programado de lunes a domingo, las sesiones terminadas este mes, la racha de semanas con actividad y el último récord de fuerza estimada por variante.
- Verificar que las sesiones sin fecha no alteran el denominador, que el domingo pertenece a la semana correcta y que no se inventan récords al iniciar el historial.

## 2. Mi progreso

- Reunir análisis e historial en dos pestañas. Priorizar el ejercicio y el periodo sobre la gestión de temporadas. Conservar búsquedas, exportaciones, tablas y filtros históricos.
- Facilitar la lectura con periodos rápidos, fechas y escala en la gráfica, detalle de la serie seleccionada y comparación del volumen con el intervalo anterior de igual duración. Separar adherencia global y resultados del ejercicio.
- Diferenciar una primera medición de un estancamiento. Mostrar la carga por sesión aunque falte el RIR y explicar cuándo existe estimación de fuerza.
- Validar periodos que cruzan el año, una única sesión, falta de datos anteriores y variantes distintas. En una segunda iteración, diseñar la vista muscular tras validar el catálogo, integrar el calendario de frecuencia y definir métricas específicas para peso corporal sin confundir cargas vacías con series reales.

## 3. Registro rápido

- Permitir sumar o restar una repetición y ajustar el peso en pasos de 1,25, 2,5 o 5 kg. Mantener la entrada manual con coma o punto.
- Comparar con la misma serie del último entrenamiento de esa variante. Copiar las repeticiones y el peso de la serie previa en un toque, conservando el esfuerzo y la nota actuales.
- Mostrar avance de la sesión y mantener el descanso global existente. Permitir deshacer ajustes antes de guardar. Para una futura acción de deshacer tras guardar, definir cómo restaurar también el temporizador y las series editadas.
- Validar los límites, la carga cero, las sesiones cerradas y que cancelar no modifique los registros.

## 4. Cierre de sesión · implementado

Al confirmar el cierre se detiene el descanso y se abre el resumen. Se puede consultar otra vez desde la sesión terminada. La duración usa la hora de inicio y la de cierre, incluidas las pausas. Si no existen ambas, se indica que falta el dato.

- Las series con repeticiones cuentan incluso con 0 kg. El volumen solo suma carga externa. Para comparar, se busca la última sesión anterior con el mismo conjunto de variantes y máquinas, independientemente del orden.
- Un récord exige una referencia previa. Se distingue superar la carga máxima de hacer más repeticiones con el mismo peso.
- La imagen se genera localmente con el título, la fecha y las métricas. El usuario elige cuándo compartirla. En navegadores sin soporte de uso compartido se descarga un PNG. La exportación JSON queda disponible por separado.

## 5. Navegación y comodidad · implementado

La barra inferior agrupa Inicio, Entrenar, Progreso, Calendario y Ajustes. Se reserva espacio para el temporizador y se oculta la barra en diálogos. Ajustes permite desactivar la vibración de guardado sin silenciar el descanso. La interfaz respeta la preferencia del dispositivo de reducir movimiento.

## 6. Metas y tendencias · implementado

En Mi progreso → Análisis, seleccionar una variante con historial y pulsar Crear meta. La meta combina kg y repeticiones. Para cada serie se toma el menor de los dos porcentajes de cumplimiento y se muestra el mejor resultado del historial. Una serie debe alcanzar ambos umbrales para completar la meta. Editar o quitar una meta no altera las sesiones.

Las metas y la preferencia de vibración se guardan en este dispositivo, fuera de las copias JSON. El desglose mensual reúne los seis últimos meses con actividad de la variante, independientemente del periodo seleccionado. La comparativa de temporada incluye la activa y usa los ejercicios prioritarios con referencias anteriores.

## Comprobaciones pendientes

Probar el menú nativo de compartir, la vibración, los márgenes de Android y el teclado en dispositivo físico. Quedan para otra iteración la vista muscular, el análisis específico de peso corporal y deshacer después de guardar.

## Validación antes de publicar

Ejecutar npm run verify, probar sin datos y con historial, comprobar ambos temas en pantallas estrechas y hacer una prueba en Android con teclado y temporizador. Preparar una versión interna solo tras validar estos recorridos. No cambiar la versión de producción durante el desarrollo.

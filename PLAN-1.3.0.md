# Strength Tracker 1.3.0 · Plan semanal y biblioteca de ejercicios

**Estado** · Versión 1.3.0 implementada y compilada para Android el 20 de diciembre de 2026. Pendiente de prueba en dispositivo y distribución interna.

La [guía de uso](README.md) explica cómo ampliar la biblioteca. Los cambios se guardan en la base local existente. La agrupación de variantes requiere confirmación y puede deshacerse. La progresión se conserva como texto y el informe requiere que el usuario decida qué compartir.

Antes de publicar, probar la actualización desde 1.2.0 en un Android con historial, comprobar la restauración y contrastar el informe con un plan semanal real del generador habitual.

## El recorrido que queremos facilitar

1. **Preparar.** Desde la biblioteca, elegir el material del gimnasio y copiar un catálogo compacto con los nombres e identificadores que debe utilizar ChatGPT.
2. **Importar.** Pegar el JSON de la semana o abrir el archivo. Revisar únicamente las coincidencias dudosas y los cambios respecto a una semana ya guardada.
3. **Entrenar.** Ver el plan original, registrar lo realizado y, si hace falta, anotar por qué se cambió una serie, una máquina o un ejercicio.
4. **Revisar.** Ver qué se completó, qué cambió y dónde faltan datos. Permitir cerrar una semana incompleta sin inventar resultados.
5. **Preparar la siguiente semana.** Exportar los resultados y el catálogo elegido. El usuario decide qué comparte con ChatGPT. La nueva semana vuelve como un plan independiente.

La progresión la define el plan importado. La app calcula diferencias y conserva el historial sin modificar la próxima carga. Para entrenamientos manuales se mantienen la creación desde cero, la duplicación y la consulta de la última sesión.

## Punto de partida y decisiones

- [Catálogo](www/js/exerciseCatalog.js) contiene 50 ejercicios, 47 máquinas o implementos y 693 alias de ejercicios. La app ya admite altas personalizadas desde una sesión. Los recuentos corresponden al catálogo incluido, no a los datos del teléfono.
- [Validación](www/js/validate.js) admite planes planos y por serie. Al limpiar una semana descarta campos como `pattern` y no guarda un objetivo de RIR por serie. Se debe distinguir la progresión ya expresada en cargas y repeticiones de las reglas adicionales que todavía no tienen formato acordado.
- [Lógica](www/js/logic.js) prioriza el ajuste manual sobre el plan base. La ejecución y algunos planes numeran las series desde cero, mientras que los ejemplos de importación comienzan en uno.
- [Acciones](www/js/actions.js) permite exportar una sesión y conserva una función para descargar una semana en bruto. Falta un informe semanal accesible que compare plan y ejecución.
- [Metas](www/js/milestones.js) guarda los objetivos por variante fuera del backup. Una fusión de ejercicios debe contemplarlos.
- Se propone retirar Gemini Nano del producto, incluidos los botones, la descarga y el complemento Android. Conservar rutinas y notas ya creadas con IA. Ninguna nueva integración de red. El intercambio con ChatGPT será explícito mediante archivos o texto.
- Mantener el almacenamiento local actual en la primera entrega. Medir búsquedas, tiempos de importación y tamaño de los datos antes de valorar una migración a SQLite.

## Entregas y orden de implementación

### 1. Biblioteca desde Ajustes y desde el entrenamiento · prioridad alta

**Pantalla principal.** Tres pestañas para Ejercicios, Máquinas y Variantes. Buscador por nombre, alias e identificador que ignore mayúsculas, tildes y separadores. Filtros combinables por grupo muscular, patrón, material, origen y estado. Favoritos y recientes al principio si no hay búsqueda. Mostrar cuántos resultados hay y mantener la posición al volver de una ficha.

**Ficha.** Nombre, ID copiable, alias, grupo, patrón, máquinas vinculadas, último uso, número de sesiones y acceso al historial. Para las máquinas, mostrar sus ejercicios y permitir distinguir dos modelos de una misma marca. Los IDs quedan fuera de la vista habitual de entrenamiento.

| Acción | Entrada incluida en la app | Entrada personal |
|---|---|---|
| Cambiar nombre visible o añadir alias | Preferencia local | Editar sin cambiar el ID |
| Modificar grupo o patrón | Corrección local reversible | Editar la ficha |
| Dejar de mostrar en selectores | Ocultar y poder restaurar | Archivar y poder restaurar |
| Usar en un entrenamiento | Elegir máquina o material | Misma experiencia |
| Consultar historial | Siempre disponible | También cuando se archive |

**Ejemplo.** Buscar «bench press» debe localizar «Press de pecho». Elegir Hammer Strength devuelve la variante `press_pecho-hammer_strength`. Cambiar a otra máquina mantiene el movimiento común y separa los récords. Si la máquina es desconocida, se muestra «Por identificar». No asignar una máquina por intuición.

**Eficiencia.** Construir índices de ID, nombre normalizado y alias una vez por cambio de catálogo. Calcular los recuentos de uso en una pasada por el historial. Mostrar resultados por páginas y reutilizar el mismo selector en altas, edición e importación. Evitar recorrer todas las semanas con cada pulsación.

**Aceptación.** Encontrar un ejercicio habitual y seleccionarlo en tres acciones desde el selector. Crear una máquina sin salir del formulario ni perder las series introducidas. Verificar que cambiar un nombre conserva los récords. Medir en Android con 500 ejercicios y 200 máquinas personales, con un objetivo de respuesta de búsqueda inferior a 150 ms en el percentil 95.

### 2. Integridad, duplicados y mantenimiento en bloque · prioridad alta

**Identidad.** Cada movimiento y cada máquina tienen un ID estable. La variante enlaza ambos. Mantener las claves históricas compatibles con las [reglas de generación](reglas-generacion-nuevos-ejercicios.md) y la [estrategia de normalización](estrategia-normalizacion-ejercicios-llm.md). Separar la instancia del ejercicio dentro de una sesión de su clave estadística para admitir dos bloques del mismo movimiento.

**Revisión de duplicados.** Detectar coincidencias exactas y proponer posibles equivalencias sin aplicar fusiones automáticas por similitud. Distinguir tres decisiones.

- **Añadir alias** para reconocer otra escritura en futuras importaciones.
- **Unificar duplicados** cuando las dos fichas describan la misma variante. Elegir destino, mostrar las sesiones, récords, objetivos y temporadas afectados y resolver metas incompatibles. Mantener las referencias originales y una equivalencia reversible. Impedir ciclos.
- **Mantener separados** dos movimientos o máquinas que no sean comparables. Recordar la decisión.

**Gestión masiva.** Seleccionar varias fichas para archivar, etiquetar, clasificar o añadir a una lista de gimnasio. Importar y exportar el catálogo por separado en JSON. Ofrecer CSV para editar ejercicios y máquinas en una hoja de cálculo, con plantilla, vista previa por fila y detección de IDs repetidos. Usar JSON para trasladar todas las relaciones, alias y preferencias.

**Protección.** Ampliar el backup antes de introducir fusiones. Incluir metas, equivalencias, alias personales, favoritos y archivados. Leer backups v4 sin modificar el original. Validar la copia nueva, aplicar los cambios juntos y restaurar el estado anterior si falla la escritura. Los límites actuales de restauración son 500 ejercicios y 200 máquinas personalizados. Avisar antes de superarlos y evitar descartes silenciosos.

**Aceptación.** Importar dos veces el mismo catálogo no crea duplicados. Unificar y deshacer devuelve los recuentos, las metas y las series originales. Una edición correcta de la biblioteca nunca requiere borrar semanas.

### 3. Importación semanal fiel al plan · prioridad alta

- Mantener el formato actual `payload_type: week`, `week_ref`, `sessions`, `baseline.set_plan` y el plan plano. Formalizar las extensiones opcionales tras contrastarlas con una semana real. Proponer `target_rir` por serie y un campo separado para la instrucción de progresión. Conservar la instrucción como contexto, sin ejecutarla.
- Resolver por ID estable, después por alias inequívoco. Si un ID contradice el nombre o la máquina, mostrar el conflicto. Agrupar las referencias desconocidas repetidas y resolver cada una una sola vez. Permitir vincular, crear ficha o dejar pendiente.
- En la vista previa mostrar sesiones, series, material nuevo, valores ajustados y campos no interpretados. Diferenciar 0 kg de una carga ausente. No convertir una unidad desconocida en kg ni rellenar una carga dudosa sin avisar.
- Proteger el plan original frente a cambios manuales. Guardar por separado el ajuste, la ejecución y, si el usuario lo indica, el motivo. Si cambia la máquina durante una sesión, conservar la prevista y la utilizada.
- Al reimportar el mismo `week_id`, presentar diferencias. Una corrección del plan no puede borrar resultados. Cancelar deja intactos el catálogo y la semana.

**Aceptación.** Una semana con series de cargas distintas conserva su orden e instrucciones. Un ejercicio desconocido repetido tres veces requiere una sola decisión. Importar, entrenar y volver a importar conserva las series realizadas y sus notas.

### 4. Informe semanal para ChatGPT · prioridad alta

Añadir **Revisar semana** y **Exportar resultados** en la vista semanal. Mostrar sesiones previstas, completadas, parciales y pendientes. Separar series programadas, realizadas, adicionales y omitidas. Calcular diferencias solo entre series comparables. Mostrar el RIR registrado, sin interpretar un dato ausente como cero. Para peso corporal contar series y repeticiones aunque el volumen externo sea cero.

Ejemplo de la vista de revisión para press de pecho en la misma máquina:

| Serie | Plan original | Ajuste manual | Realizado | Lectura |
|---|---|---|---|---|
| 1 | 50 kg × 8 | — | 50 kg × 8, RIR 2 | Cumplida |
| 2 | 50 kg × 8 | 47,5 kg × 8 | 47,5 kg × 7 | 1 repetición menos que el ajuste |
| 3 | 45 kg × 10 | — | Sin registrar | Pendiente de confirmar |

**Salida propuesta.** Un informe nuevo `week_result` separado de un plan importable y de un backup. Numerar las series desde 1 al intercambiar archivos y mantener una referencia estable a la serie prevista cuando se añadan o eliminen series. Ejemplo abreviado de la segunda serie:

```json
{
  "payload_type": "week_result",
  "schema_version": "1.0",
  "week_ref": { "week_id": "2026-W51", "week_number": 51 },
  "sessions": [{
    "session_id": "A",
    "status": "completed",
    "exercises": [{
      "exercise_id": "press_pecho-hammer_strength",
      "canonical_exercise_id": "press_pecho",
      "machine_id": "hammer_strength",
      "sets": [{
        "set_index": 2,
        "planned": { "load": 50, "reps": 8, "unit": "kg" },
        "adjusted": { "load": 47.5, "reps": 8, "unit": "kg" },
        "actual": { "load": 47.5, "reps": 7, "unit": "kg", "rir": null }
      }]
    }]
  }]
}
```

Permitir incluir notas personales mediante una casilla inicialmente desmarcada. Previsualizar el contenido, copiarlo o guardar el archivo. Adjuntar opcionalmente las variantes disponibles del gimnasio y las últimas referencias comparables. El selector de planes debe reconocer un informe y explicar por qué no es una semana importable.

**Texto sugerido para acompañar la exportación**

> Prepara la próxima semana en el formato de plan de Strength Tracker. Usa el informe para distinguir lo previsto, los ajustes y los resultados. Respeta las instrucciones de progresión y reutiliza los identificadores del catálogo. No supongas que una serie sin datos fue un fallo. Señala las dudas antes de cambiar de máquina o introducir una variante.

**Aceptación.** El usuario puede completar el ciclo con dos archivos, el informe saliente y el siguiente plan entrante. El informe no incorpora otras semanas completas, copias de seguridad ni notas excluidas. Comprobar la ida y vuelta con una semana parcial, una manual y una importada.

### 5. Retirada de la IA local y validación de la entrega

- Retirar sugerencias de carga, recomendaciones, generador y resumen local, junto con la comprobación de disponibilidad al arrancar. Sustituir los accesos útiles por «Última sesión», «Duplicar» y «Revisar semana».
- Quitar el complemento de Capacitor y sincronizar Android. Revisar ayuda, documentación y pruebas de compatibilidad. Verificar que semanas y notas generadas anteriormente siguen siendo legibles.
- Ejecutar compilación, lint y pruebas del proyecto. Añadir casos de migración, restauración, importación ambigua y comparación de series. Probar sin red, con tema claro y oscuro, en pantalla estrecha y en Android real antes de distribuir una nueva prueba interna.

## Primer incremento para probar

Empezar con una biblioteca de consulta, búsqueda, filtros, favoritos y exportación compacta para ChatGPT. Añadir después la edición reversible y la revisión de duplicados. El primer incremento ya debe servir para preparar un plan semanal sin escribir identificadores a mano.

Antes de cerrar el contrato de importación, contrastar un JSON semanal real con la vista previa y el informe esperado. Quedan por concretar cómo expresa el generador la progresión y si el usuario necesita varios gimnasios o una única lista de material.

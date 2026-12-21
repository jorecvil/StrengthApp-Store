# StrengthApp-Store (Strength Tracker)

Aplicación móvil y web de gestión de entrenamientos de fuerza, progresión y cálculo de 1RM. **100% Offline-first, sin backend, sin cuentas y sin publicidad.**

Construida con HTML5/CSS3/JavaScript vanilla y empaquetada para Android con **Capacitor 8**.

## Versión 1.6.2 · Prueba interna

En **Semana**, toca la tarjeta del día para abrirlo o **Editar día** para cambiar título, objetivo, fecha y duración. Al guardar vuelves a la semana. En el día, toca una fila para abrir el ejercicio. **Marcar fin** vuelve a la lista y destaca el siguiente pendiente. **Detalles del día** muestra el objetivo completo, la duración prevista, las notas y la exportación JSON.

## Versión 1.6.1

En **Ajustes → Descanso** puedes apagar el contador para todos los ejercicios o configurar la duración general y las notificaciones de Android. Al apagarlo se cancela la cuenta atrás activa y se conservan los tiempos específicos. En **Entrenamiento** puedes cambiar de vista, ampliar los controles y ajustar la vibración.

Puedes abrir el entrenamiento para consultar el plan. Pulsa **Iniciar sesión** para empezar a contar el tiempo y registrar series.

Durante el entrenamiento, la lista compacta muestra **Plan**, **Anterior** y **Hoy** en kg × repeticiones. Ajusta la primera serie pendiente, elige el RIR si quieres y pulsa **Registrar serie**. Toca una fila para editar o añadir una nota. En **Más opciones** puedes volver a la lista detallada. La preferencia se guarda en el dispositivo.

Cada serie busca su última referencia en sesiones completadas. Si falta la tercera serie en la última sesión, se busca en sesiones anteriores. La prioridad es la misma máquina, después los historiales agrupados y finalmente el equipo equivalente indicado en Biblioteca para el mismo ejercicio. La referencia muestra su fecha y, cuando procede, su origen. Los historiales de equipos equivalentes se mantienen separados.

## Versión 1.6.0

Al entrenar, cada serie muestra la referencia de la última sesión completada con la misma variante y máquina. Al registrarla aparecen las diferencias de carga y repeticiones. Las series extra y descendentes se comparan por separado.

En Android, abre el resumen y pulsa **Enviar esta sesión** o activa **Ajustes → Health Connect → Activar envío de próximas sesiones**. Se necesita una serie realizada y horas válidas. El único permiso de salud es `WRITE_EXERCISE`. Puedes revocarlo en Ajustes y eliminar registros desde Health Connect.

## Versión 1.5.0

En **Mi progreso** toca el mapa para ver las series del grupo muscular principal. El calendario muestra doce semanas de actividad. Configura tus objetivos en **Constancia y objetivos** o exporta el resumen mensual. Abre una máquina en **Biblioteca** para guardar asiento, respaldo, agarre, incremento y una referencia equivalente.

Durante una sesión puedes registrar directamente el objetivo de una serie sin RIR. Para editarlo, utiliza el círculo de la serie. En **Vista y técnicas de entrenamiento** asigna la misma letra a los ejercicios de una superserie. Tras completar el último peso puedes añadir una serie descendente. En **Revisar semana** puedes activar la inclusión del perfil deportivo al preparar el próximo plan.

### Vincular dos Android mediante Drive

1. Guarda una copia independiente en cada móvil. En una carpeta privada de Drive, crea desde **Backups → Drive** un archivo de sincronización diferente por dispositivo. Identifica los archivos por su nombre y fecha.
2. En el segundo móvil selecciona **Vincular archivo del otro móvil** y abre el del primero. Si el segundo estaba vacío, espera a recibir el primer plan y a que Drive termine de subir su archivo.
3. En el primero vincula el archivo del segundo. Comprueba los resultados en ambos móviles. Si hay un conflicto, revisa las dos versiones de la sesión antes de elegir.
4. Si el proveedor no admite permisos persistentes, usa la copia manual. La app intenta intercambiar datos al abrir y al finalizar sesiones. No hay un servicio continuo en segundo plano. Los borrados no se propagan automáticamente.

Los archivos de intercambio contienen datos personales y notas en JSON legible. Desconectar mantiene ambos archivos. Las fotos y el perfil deportivo se quedan en cada dispositivo. Consulta el [plan de la entrega](PLAN-1.5.0.md).

## Novedades de la versión 1.4.0

- **Semana → Revisar semana → Preparar próxima semana**. Revisa las instrucciones, el gimnasio y las últimas semanas que quieras incluir. Copia el contenido o guarda el JSON para compartirlo manualmente. Las notas y el historial adicional son opcionales.
- **Entrenar → Ejercicio**. Activa los controles grandes, ajusta el descanso general o por ejercicio y cambia de equipo para las series siguientes. Una corrección conserva el temporizador.
- **Mi progreso → Comparar semanas y grupos musculares**. Consulta el porcentaje de series previstas registradas, el volumen por grupo y la diferencia de RIR. Los avisos de posible estancamiento usan cuatro sesiones comparables.
- **Biblioteca**. Añade fotos locales a las máquinas y revisa alternativas por patrón y gimnasio. En la vista previa de un plan puedes recordar nombres nuevos. Para revocarlos edita los alias de la ficha.
- **Backups**. Elige copia diaria o semanal al abrir con cambios. Puedes deshacer la última importación mientras exista su copia previa. Revisa las diferencias antes de restaurar, porque la restauración abarca la base completa.
- **Android → Backups → Guardar en Drive o en el dispositivo**. Selecciona la ubicación y comprueba la subida en Drive. En otro móvil, elige **Restaurar desde archivo**, abre la copia y elige fusionar o sobrescribir. El archivo incluye notas de entrenamiento. Las fotos y los ajustes locales quedan fuera.

Consulta el [plan y las pruebas de aceptación](PLAN-1.4.0.md).

## Biblioteca y planificación semanal

1. Abre **Biblioteca** y añade ejercicios o equipos. Usa los alias para reconocer un ejercicio con nombres distintos. En **Gimnasios**, selecciona el material disponible en cada centro.
2. Para editar en bloque, exporta el CSV. Conserva los identificadores existentes y deja el campo `id` vacío en las altas. Utiliza `ejercicio` o `maquina` en la columna `tipo` y separa los alias con `|`. Revisa la vista previa antes de confirmar.

   ```csv
   tipo,id,nombre,grupo,patron,marca,modelo,alias
   ejercicio,,Remo unilateral en banco,espalda,tiron,,,Remo en banco|One arm row
   ```

3. Comparte con tu asistente el **Catálogo para ChatGPT** del gimnasio y pide un plan semanal con esos identificadores. Importa el plan y revisa las coincidencias dudosas. Puedes vincularlas a fichas existentes, crearlas o dejarlas pendientes.
4. Al terminar, abre **Revisar semana**. Comprueba las diferencias entre el plan, los ajustes y las series registradas. Elige si quieres incluir notas y copia o exporta el informe para preparar la semana siguiente. El asistente externo recibe solo lo que tú le envíes.

La biblioteca admite hasta 500 ejercicios y 200 equipos personales. Para trasladar la biblioteca usa su JSON. Para conservar también metas y entrenamientos usa la copia de seguridad completa. El [plan de la versión](PLAN-1.3.0.md) describe el flujo y los criterios de prueba.

---

## 🤖 Generación de Rutinas con Inteligencia Artificial

Strength Tracker es compatible de forma nativa con rutinas generadas por **ChatGPT, Claude, Gemini, DeepSeek** o cualquier otro LLM.

### 📋 Prompt Estándar para tu Asistente de IA

Copia y pega este prompt en tu IA favorita para que diseñe tu semana de entrenamiento en el formato exacto de la app:

```markdown
Actúa como un entrenador personal y metodólogo de fuerza de élite. Diseña un plan de entrenamiento semanal estructurado y devuélvelo ÚNICAMENTE como un bloque de código JSON válido, sin texto introductorio ni explicaciones fuera del JSON, siguiendo estrictamente esta estructura:

{
  "schema_version": "1.0",
  "payload_type": "week",
  "week_ref": {
    "week_id": "2026-W34",
    "week_number": 1,
    "notes": "Estrategia S+1: [Foco Metodológico]. [SALUD]: Estado."
  },
  "sessions": [
    {
      "session_id": "A",
      "title": "Titulo Sesión",
      "goal_summary": "Objetivo (ej: Fuerza máxima o Estrés metabólico)",
      "estimated_duration_min": 60,
      "exercises": [
        {
          "exercise_id": "press_pecho-hammer_strength",
          "name": "Press de Pecho en Máquina",
          "equipment_csv_name": "press_pecho-hammer_strength",
          "machine_name": "Hammer Strength Iso-Lateral Chest Press",
          "pattern": "push_horizontal",
          "recommendations": "Tips técnicos (incluir Tempo si aplica, ej: 3-0-1)",
          "baseline": {
            "set_plan": [
              { "set_index": 1, "reps": 8, "load": 50, "unit": "kg" },
              { "set_index": 2, "reps": 12, "load": 45, "unit": "kg" }
            ]
          }
        },
        {
          "exercise_id": "core_1",
          "name": "Plancha Abdominal",
          "equipment_csv_name": "colchoneta",
          "pattern": "core",
          "baseline": { "planned_sets": 3, "planned_reps": 15, "planned_load": 0 }
        },
        {
          "exercise_id": "opt_1",
          "name": "[OPCIONAL] Elevaciones Laterales",
          "equipment_csv_name": "mancuernas",
          "pattern": "isolation",
          "is_optional": true,
          "baseline": { "planned_sets": 2, "planned_reps": 15, "planned_load": 0 }
        }
      ]
    }
  ]
}
```

### 📥 Cómo cargarlo en la App
1. Copia la respuesta JSON generada por la IA.
2. Abre **Strength Tracker**.
3. Toca **Importar** (en la pantalla de inicio o en el menú).
4. Toca el botón **📋 Pegar desde portapapeles** (o pega el texto directamente).
5. ¡Listo! Tu semana, días, ejercicios, series y cargas quedan cargados al instante.

---

## 📱 Estructura del Proyecto

```
StrengthApp-Store/
├── www/                       # Aplicación Web (Offline-first)
│   ├── index.html             # Shell mínimo: carga CSS + dist/app.js
│   ├── css/styles.css         # Sistema de diseño "Clean Native Athletics"
│   ├── js/                    # 20 módulos ES (app, ui, actions, logic, analytics, calendar…)
│   └── dist/app.js            # Bundle IIFE generado por esbuild
├── android/                   # Proyecto Android nativo (Capacitor 8)
├── tests/                     # Suites Node ESM (sin framework)
├── scripts/                   # build, prune de assets, benchmark, setup de entorno
├── docs/                      # Documentación para GitHub Pages (Privacy, Prompt IA, Release, PERF)
├── .github/workflows/         # CI/CD (Lint, Tests, Build AAB, GitHub Pages)
├── play-assets/               # Assets de Google Play (Ficha, iconos, gráficos, capturas)
├── DESIGN.md                  # Especificación del sistema de diseño
├── status.md                  # Estado del proyecto y bloqueos de release
├── CHANGELOG.md               # Historial de versiones
├── AUDITORIA-2026-10.md       # Auditoría técnica: bugs, usabilidad y backlog
└── package.json               # Configuración y dependencias
```

---

## 🛠️ Comandos de Desarrollo

```bash
# Instalar dependencias
npm install

# Ejecutar las suites automatizadas
npm test

# Ejecutar linter
npm run lint

# Sincronizar cambios web con el proyecto Android
# (también poda www/js y el source map del paquete: no viajan en el APK)
npm run sync

# Servir localmente para pruebas web
npm run serve
```

## ✅ Estado de verificación

La comprobación local completa se ejecuta con:

```bash
npm run verify
```

Este comando genera el bundle, verifica su presencia, ejecuta ESLint y las **40
suites** automatizadas actuales. Áreas cubiertas:

- seguridad e integridad (XSS, validación, merge, backups, cuota);
- analítica, caché de analítica, RIR, temporadas y migración de esquema v4;
- variantes por ejercicio + máquina, catálogos personalizados y alta manual;
- importación tolerante de semana/día/backup, archivos y portapapeles;
- export/import de un día, auto-agenda y fechas editables;
- calendario planificado/completado/fuera de plan/vencido;
- numeración de semanas, bloqueo y reapertura de sesión, borrado/undo de series, búsqueda y archivos;
- dispatcher de cambios, ausencia de manejadores inline y de diálogos nativos;
- debounce de guardado, preview de importación, integridad de datos y auditoría;
- versión/assets, formularios, confirms, biblioteca, intercambio de planes e informes, rendimiento y regresiones heredadas.

> **Migración v4:** si actualizas desde la versión anterior, lee [`docs/MIGRACION-v4.md`](docs/MIGRACION-v4.md). La app guarda una copia `__pre_v4` antes de migrar.

Benchmark de rendimiento (falla si `render` ≥ 500 ms o `save` ≥ 50 ms):

```bash
npm run perf
```

El estado verificado, los bugs abiertos y el backlog están en
[`status.md`](status.md) y [`AUDITORIA-2026-10.md`](AUDITORIA-2026-10.md).

Para crear un APK instalable de desarrollo en Android:

```bash
npm run android:build
cd android
./gradlew assembleDebug
```

El resultado es `android/app/build/outputs/apk/debug/app-debug.apk`. Es un APK
de depuración firmado con la clave debug local: es apropiado para instalación
personal y pruebas, pero no para publicar en Google Play.

---

## 🚀 Publicación y Google Play

- **Bundle ID:** `com.strength.app`
- **Versión:** `v1.6.2` (`versionCode 10602`, derivado de `package.json`)
- **Política de Privacidad:** `https://jorecvil.github.io/StrengthApp-Store/privacy.html` (requiere activar GitHub Pages; comprueba que devuelve `200`).
- **Ficha de Google Play:** Textos y capturas en `play-assets/STORE-LISTING.md`
- **Build AAB:** Automatizado con GitHub Actions en `.github/workflows/release.yml`
- **Guía completa de release (versión, firma, R8, backup, checklist Play):** [`docs/RELEASE.md`](docs/RELEASE.md)
- **Guía paso a paso para publicar:** [`docs/PUBLICAR-PLAY.md`](docs/PUBLICAR-PLAY.md)

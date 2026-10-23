# StrengthApp-Store (Strength Tracker)

Aplicación móvil y web de gestión de entrenamientos de fuerza, progresión y cálculo de 1RM. **100% Offline-first, sin backend, sin cuentas y sin publicidad.**

Construida con HTML5/CSS3/JavaScript vanilla y empaquetada para Android con **Capacitor 8**.

> **Estado:** v1.1.0 verificada (`npm run verify` en verde). Pendiente de firma de
> producción y commit del trabajo de septiembre. Ver [`status.md`](status.md), la
> [`auditoría técnica`](AUDITORIA-2026-10.md) y el
> [`plan de implementación`](PLAN-IMPLEMENTACION-2026-10.md) (no iniciado).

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
├── tests/                     # 40 suites Node ESM (sin framework)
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
- versión/assets, formularios, confirms, IA on-device con mocks, rendimiento y regresiones heredadas.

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
- **Versión:** `v1.1.0` (`versionCode 10100`, derivado de `package.json`)
- **Política de Privacidad:** `https://jorecvil.github.io/StrengthApp-Store/privacy.html` (requiere activar GitHub Pages; comprueba que devuelve `200`).
- **Ficha de Google Play:** Textos y capturas en `play-assets/STORE-LISTING.md`
- **Build AAB:** Automatizado con GitHub Actions en `.github/workflows/release.yml`
- **Guía completa de release (versión, firma, R8, backup, checklist Play):** [`docs/RELEASE.md`](docs/RELEASE.md)
- **Guía paso a paso para publicar:** [`docs/PUBLICAR-PLAY.md`](docs/PUBLICAR-PLAY.md)

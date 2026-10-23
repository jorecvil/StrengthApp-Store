# StrengthApp-Store — Explicación del Proyecto

## ¿Qué es?

**Strength Tracker** es una aplicación web + móvil (Android) para gestionar entrenamientos de gimnasio. Funciona 100% offline, sin cuentas ni anuncios.

- **Versión web:** `www/index.html` — shell mínimo que carga `www/css/styles.css` y el bundle `www/dist/app.js` (generado con esbuild desde 20 módulos ES en `www/js/`). Corre en cualquier navegador moderno.
- **Versión Android:** empaquetada con Capacitor como app nativa para Google Play.

---

## ¿Cómo se creó?

### 1. Base de partida
Se tomó `www2/index.html` (StrengthApp v6.6) — una app web con:
- CRUD manual de semanas, sesiones, ejercicios y series
- RIR/RPE (esfuerzo percibido) y cálculo de 1RM (Epley)
- Historial por ejercicio, récords personales
- Exportación a CSV y JSON
- Backups diarios con fusión de datos
- Merge/Replace de semanas

### 2. Infraestructura Android (Capacitor)
```
npm install @capacitor/core @capacitor/android @capacitor/cli @capacitor/share @capacitor/filesystem
npx cap add android          # Crea proyecto Android base
npm run sync                 # Copia www/ → android/app/src/main/assets/public/ y poda www/js + source map
```

### 3. Firma de la app
- Se generó un keystore de prueba (`android/keystore/strengthapp-test.jks`); la clave de producción sigue pendiente (ver `status.md`)
- Se configuró `signingConfigs.release` en `android/app/build.gradle`
- Se construyó el AAB con `./gradlew bundleRelease`

### 4. Assets de Google Play
- Icono 512×512 (generado con Pillow desde la app web)
- Feature graphic 1024×500 (diseño oscuro con barras de progreso)
- 7 capturas de pantalla (1080×2340) generadas con Chrome headless
- Política de privacidad (`PRIVACY.md`)
- Listing completo (`STORE-LISTING.md`)

---

## Estructura de archivos

```
StrengthApp-Store/
│
├── www/                          # Fuente de la app web
│   ├── index.html                # Shell: CSS + dist/app.js
│   ├── css/styles.css            # Sistema de diseño
│   ├── js/                       # 20 módulos ES (app, ui, actions, logic, analytics, calendar…)
│   └── dist/app.js               # Bundle generado por esbuild
│
├── android/                      # Proyecto Android (Capacitor + Gradle)
│   ├── app/build.gradle          # Config: minSdk 28, targetSdk 36, firma release
│   ├── capacitor.settings.gradle
│   ├── keystore.properties       # ⚠️ NO versionar (apunta a la keystore)
│   ├── keystore/                 # ⚠️ Claves (test y release)
│   ├── gradlew.bat               # Para build en Windows
│   └── gradlew                   # Para build en Linux
│
├── android/app/build/outputs/    # Resultados del build
│   ├── bundle/release/app-release.aab
│   └── apk/debug/app-debug.apk
│
├── tests/                        # 40 suites Node ESM
├── scripts/                      # build, prune, perf, setup
├── play-assets/                  # Todo para Google Play
│   ├── icon-512x512.png        # Icono de la app
│   ├── feature-graphic-1024x500.png  # Gráfico destacado
│   ├── shot-*.png               # 7 capturas de pantalla
│   ├── PRIVACY.md              # Política de privacidad
│   └── STORE-LISTING.md        # Textos del listing + checklist
│
├── scripts/                      # Utilidades de build
│   ├── setup_env.sh            # Instala JDK + SDK + Node (Linux)
│   └── build_windows.ps1       # Build AAB desde Windows
│
├── capacitor.config.json        # Config: appId com.strength.app
├── package.json                 # Dependencias Capacitor 8
├── .gitignore                   # Excluye node_modules y builds (⚠️ aún no cubre android/keystore/)
├── README.md                    # Documentación técnica
├── status.md                    # Estado del proyecto
├── AUDITORIA-2026-10.md         # Bugs, usabilidad y backlog
└── PLAN-IMPLEMENTACION-2026-10.md  # Plan de ejecución (no iniciado)
```

---

## Problema técnico resuelto: WSL2 ARM64

El equipo usa **Windows ARM64** (Qualcomm Snapdragon) con WSL2 Linux. Esto creó un problema específico:

- **AGP (Android Gradle Plugin)** necesita `aapt2` para empaquetar la app
- `aapt2` de AGP **no tiene build para `linux-aarch64`** (solo `linux-x86_64`)
- WSL2 está en modo **linux-aarch64** → `aapt2` descargado falla con `ENOEXEC`
- No hay `/dev/kvm` → emulador Android x86 no funciona

**Solución:** ejecutar el build en el **host Windows** (que tiene emulación x64 vía Prism), usando el JBR de Android Studio y el SDK de Windows. El script `build_windows.ps1` automatiza esto.

---

## Datos de la app (modelo)

```
┌──────────────┐
│     Week     │  weeks → sessions → exercises → sets
├──────────────┤                  │           │
│ name         │                  │           ├── load (kg)
│ date         │                  │           ├── reps
│ notes        │                  │           ├── rir (0-4)
├──────────────┤                  │           └── notes
│ [sessions]───┼──→ Session       │
└──────────────┘    ├── name      │
                    ├── date      ├── Exercise
                    ├── type      │   ├── name
                    ├── status    │   ├── machine
                    └── notes     │   └── sets[]
                                  │
                    └── [sets]─────┘
```

- **1RM estimado:** fórmula de Epley: `load × (1 + reps/30)`
- **Récords personales:** mejor 1RM histórico por ejercicio
- **Persistencia:** localStorage + backups automáticos (últimos 5, tras 30 s de inactividad)
- **Importación/Exportación:** JSON completo o por semana
- **Compatibilidad con IA:** importación directa de rutinas generadas por ChatGPT, Claude, Gemini y DeepSeek

### Esquema JSON para Generación con IA (LLMs)

El parser de importación (`validate.json`) acepta de forma nativa la siguiente estructura estándar:

```json
{
  "schema_version": "1.0",
  "payload_type": "week",
  "week_ref": {
    "week_id": "YYYY-WXX",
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

---

## Cómo subir a GitHub (paso a paso)

### 1. Autenticarse con GitHub
```bash
export PATH="$HOME/bin:$PATH"
gh auth login --hostname github.com --git-protocol https --web
```
Abrirá un navegador. Copia el código y autoriza.

### 2. Inicializar el repo
```bash
cd /home/jorecvil/projects/Gimnasio/StrengthApp-Store
git init
git add .
git commit -m "StrengthApp v6.0: web + Android + Play Store assets"
```

### 3. Crear repo en GitHub y subir
```bash
gh repo create StrengthApp-Store --public --source=. --remote=origin --push
```

### 4. Verificar
```bash
gh repo view --web  # Abre el repo en el navegador
```

---

## Cómo publicar en Google Play

1. **Cuenta de desarrollador:** crear en [play.google.com/console](https://play.google.com/console) (25 USD)
2. **Keystore real:** generar tu propia clave (no usar la de prueba):
   ```bash
   keytool -genkeypair -v -keystore keystore/mi-clave.jks -alias mi-app \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
3. **Actualizar `keystore.properties`** con la ruta a tu nueva clave
4. **Rebuild:** `cd android && ./gradlew bundleRelease`
5. **Subir AAB:** arrastrar `android/app/build/outputs/bundle/release/app-release.aab` en Play Console → Producción
6. **Ficha:** copiar textos de `play-assets/STORE-LISTING.md`
7. **Capturas reales:** instalar `android/app/build/outputs/apk/debug/app-debug.apk` en tu móvil y capturar

---

## Comandos útiles

| Comando | Descripción |
|---|---|
| `python3 -m http.server 4173 --directory www` | Ver la web localmente |
| `npx cap sync android` | Sincronizar www → Android |
| `cd android && ./gradlew bundleRelease` | Build AAB (Linux x86) |
| `powershell -File scripts/build_windows.ps1` | Build AAB (Windows ARM) |
| `npx cap open android` | Abrir en Android Studio |

---

## Licencia / Uso

Proyecto privado del usuario. No usa frameworks externos ni dependencias de terceros más allá de Capacitor (para el empaquetado Android).

# Ficha de Google Play — Strength Tracker

Contenido listo para copiar y pegar en Google Play Console.

---

## 1. Datos Generales

- **Nombre de la app:** Strength Tracker
- **Idioma principal:** Español (España o Latinoamérica)
- **Descripción corta (80 caracteres máx):**
  `Entrenamiento de fuerza y 1RM. 100% offline, sin anuncios e importación con IA.`
- **Descripción larga (4000 caracteres máx):**

```text
Strength Tracker es tu cuaderno digital de entrenamiento de fuerza, progresión y 1RM: 100% offline, sin cuentas y sin anuncios.

🤖 CREA TUS RUTINAS CON INTELIGENCIA ARTIFICIAL
Pídele a ChatGPT, Claude, Gemini o tu asistente favorito que planifique tu semana. Strength Tracker incluye un prompt y formato estándar para que copies el JSON generado y lo pegues en la app en un solo segundo con el botón "Pegar desde portapapeles".

📋 PLANIFICA
Organiza tus semanas y sesiones con total libertad o añade días ad-hoc según tu fatiga. Cada sesión detalla ejercicios, máquinas recomendadas y el plan de series, repeticiones y cargas.

💪 ENTRENA CON PRECISIÓN
Durante el entrenamiento registra tus series con facilidad táctil:
- Botones grandes optimizados para uso con una mano.
- Carga real levantada y repeticiones.
- Valoración precisa de esfuerzo percibido mediante RIR (Repeticiones en Reserva) o RPE (0 a 4+).
- Bloqueo de pantalla automático durante la sesión para que tu móvil no se apague entre descansos.

📈 ANALIZA TU FUERZA
- Estimación automática de tu 1RM (Fórmula de Epley).
- Detección de récords personales por ejercicio.
- Historial gráfico y resúmenes de progresión mensual y últimos 30 días.
- Exportación de tus marcas y entrenamientos a formato CSV y JSON.

💾 RESPALDO Y PRIVACIDAD TOTAL
- Respaldo automático diario local.
- Motor de fusión inteligente con resolución de conflictos si importas datos desde otro dispositivo.
- Exportación directa para compartir o guardar en tu carpeta de archivos.
- Tus datos NUNCA salen de tu dispositivo: no hay servidores, no hay rastreadores ni analítica de terceros.

POR QUÉ ELEGIR STRENGTH TRACKER:
✓ 100% Offline: entrena en sótanos o sin cobertura sin interrupciones.
✓ Sin registros ni suscripciones: abre la app y entrena.
✓ Compatible con IA para generar rutinas estructuradas en segundos.
✓ Diseño Clean Native Athletics: alto contraste en modo claro y modo oscuro para ver claramente en el gimnasio.

Descárgala gratis y lleva el control real de tu progresión de fuerza hoy mismo.
```

---

## 2. Categorización y Contacto

- **Categoría:** Salud y estado físico
- **Etiquetas:** Fitness, Entrenamiento de fuerza, Gimnasio, Cuaderno de entrenamiento
- **URL de Política de Privacidad:** `https://jorecvil.github.io/StrengthApp-Store/privacy.html`
  - **Antes de enviar:** activa GitHub Pages (Settings → Pages → GitHub Actions) y comprueba que la URL devuelve `200`. A 2026-10-23 devuelve 404.
- **URL de soporte / Prompt IA:** `https://jorecvil.github.io/StrengthApp-Store/prompt-ia.html` (misma comprobación).
- **Email de contacto:** Tu correo de desarrollador

---

## 3. Gráficos (Listos en `play-assets/`)

| Elemento | Archivo | Dimensiones |
|---|---|---|
| **Icono de la app** | `icon-512x512.png` | 512 × 512 px (PNG 32 bits) |
| **Gráfico de funciones (Feature Graphic)** | `feature-graphic-1024x500.png` | 1024 × 500 px |
| **Capturas de pantalla móvil** | `shot-home.png`, `shot-week.png`, `shot-session.png`, `shot-exercise.png`, `shot-history.png`, `shot-exercise_history.png`, `shot-backups.png` | 1080 × 2340 px |

---

## 4. Declaración de Seguridad de Datos (Data Safety)

- **¿La app recopila datos?** → **No**, la app no recopila ni comparte datos de usuario.
- **Permisos requeridos:** Únicamente `INTERNET` (requerido por el contenedor WebView local; no se transmiten datos a servidores externos).
- **Publicidad:** No contiene anuncios.
- **Compras integradas:** No contiene compras in-app.

---

## 5. Clasificación de Contenido (IARC)

- Cuestionario IARC: **Todos los públicos (3+) / PEGI 3 / USK 0**.

---

## 6. Versión de Lanzamiento

- **Bundle ID:** `com.strength.app`
- **versionCode:** `10200` (derivado automáticamente de `package.json`: mayor·10000 + menor·100 + parche)
- **versionName:** `1.2.0`
- **Target SDK:** 36 · **Min SDK:** 28 (Android 9) — requisito de `@capacitor/local-llm` (Gemini Nano)
- **Firma:** upload key en `~/.keys/android/covaelabs-upload.jks` + `android/keystore.properties` (gitignored). AAB en `android/app/build/outputs/bundle/release/app-release.aab`.

---

## 7. Notas de la versión (What's new) — para pegar en Play Console

**Strength Tracker 1.2.0** (versionCode 10200)

```text
Mejoras y correcciones de esta versión:
• Notas y recomendaciones unificadas en un solo cuadro por ejercicio.
• Pantalla de ejercicio reordenada: recomendaciones arriba y editar/eliminar abajo.
• Modal de registro de series más compacto: cabe en el móvil sin scroll ni desbordes.
• Corrección: al cambiar de máquina y de plan (series/reps/kg) a la vez, el plan ya no se perdía.
• Más usabilidad y contraste alto en móvil.
```

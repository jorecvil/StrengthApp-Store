# Release — Strength Tracker

Guía de publicación. Todo lo que se automatiza vive en `.github/workflows/release.yml`.

---

## 1. Versión (fuente única de verdad)

`package.json` → `"version"` es la única fuente. `android/app/build.gradle` la lee en tiempo de configuración:

```js
versionCode = Math.max(1, mayor * 10000 + menor * 100 + parche)   // 1.1.0 → 10100
versionName = packageJson.version                                   // "1.1.0"
```

Para publicar:

```bash
npm version <nueva> --no-git-tag-version   # o edita package.json a mano
```

Comprueba la versión compilada:

```bash
cd android && ./gradlew -q :app:printVersion
# APP_VERSION versionCode=10100 versionName=1.1.0
```

> El CI falla si la etiqueta del release no coincide con `package.json`.

---

## 2. Firma

- **Keystore de producción:** `keystore/strengthapp-release.jks` (gitignored).
- **Configuración:** `android/keystore.properties` (gitignored). Plantilla: `android/keystore.properties.example`.
- **Material de test:** `android/keystore/strengthapp-test.jks` y `android/keystore.properties.test` existen en el árbol de trabajo y **no** están cubiertos por `.gitignore`. Añadir `android/keystore/` y `android/keystore.properties*` antes de commitear.
- **Ruta relativa:** `storeFile` se resuelve desde `android/app/`, por eso el ejemplo usa `../../keystore/...`.
- **Fallback:** si `keystore.properties` no existe, `bundleRelease` se firma con la clave de depuración → sirve para probar, **no** para subir a Play.

### Regla de oro

> **El keystore se genera una sola vez y no se puede regenerar.** Si se pierde, sólo Google Play permite generar una *upload key* nueva (Play App Signing). Guárdalo fuera del repositorio y en un gestor de contraseñas.

```bash
keytool -genkeypair -v -keystore keystore/strengthapp-release.jks \
  -alias strengthapp -keyalg RSA -keysize 2048 -validity 10000
```

### Secrets de GitHub (requeridos por `release.yml`)

| Secret | Contenido |
|---|---|
| `KEYSTORE_BASE64` | `base64 -w0 keystore/strengthapp-release.jks` |
| `KEYSTORE_PASSWORD` | contraseña del keystore |
| `KEY_PASSWORD` | contraseña de la clave `strengthapp` |

---

## 3. Build local

```bash
# 1. Quality gate completo (build + eslint + 17 suites de tests)
npm run verify

# 2. Sincronizar web → Android. Borra del paquete las fuentes www/js/ y
#    dist/app.js.map (npm run sync encadena scripts/prune-android-assets.js)
npm run sync

# 3. APK de depuración (firma debug, sufijo .dev opcional con -Pandroid.injected.build.type=dev)
cd android && JAVA_HOME=$HOME/.local/share/jdk21 ./gradlew assembleDebug

# 4. AAB de producción (R8 + resource shrinking + firma de release)
cd android && JAVA_HOME=$HOME/.local/share/jdk21 ./gradlew bundleRelease
# → android/app/build/outputs/bundle/release/app-release.aab
```

Los pasos 1 y 2 en un solo comando, sin dejar source map en `www/dist`:

```bash
npm run android:build          # SOURCEMAP=0 npm run verify && npm run sync
```

Comprueba versión y firma de un APK:

```bash
$ANDROID_HOME/build-tools/36.0.0/aapt dump badging app-release.apk | head -3
```

---

## 4. Minificación (R8)

`release` usa `minifyEnabled true` + `shrinkResources true` con `proguard-android-optimize.txt`.

Las reglas viven en `android/app/proguard-rules.pro` y cubren:

- **Capacitor** — el bridge resuelve `@CapacitorPlugin` por reflexión.
- **Gson** — `TypeToken` y `@SerializedName` (usado por el bridge JSON).
- **ML Kit GenAI** — `com.google.mlkit.genai.**` (usado por `@capacitor/local-llm`).

Si una actualización de Capacitor o del plugin de IA rompe el build de release, el síntoma típico es un `ClassNotFoundException` en logcat **sólo en release**. Añade la regla mínima necesaria y comenta en el `.pro` por qué.

---

## 5. Copia de seguridad de Android

`AndroidManifest.xml`:

```xml
android:allowBackup="true"
android:fullBackupContent="@xml/backup_rules"            <!-- API ≤ 30 -->
android:dataExtractionRules="@xml/data_extraction_rules" <!-- API ≥ 31 -->
```

Al declarar `<include>` la lista es **blanca**: sólo se copian `database`, `sharedpref` y `file` (dónde vive el WebView con `localStorage`). `cache/` y lo externo quedan fuera por omisión. La app es offline-first, por eso el backup del sistema sí se respalda.

---

## 6. Checklist Play — P0

- [x] **Firma:** upload key propia, `keystore.properties` gitignored, secrets en GitHub.
- [x] **Fichas:** textos en `play-assets/STORE-LISTING.md`, gráficos en `play-assets/` (icono 512², feature graphic, 7 capturas).
- [x] **Privacidad:** `play-assets/PRIVACY.md` enlazable en `https://jorecvil.github.io/StrengthApp-Store/privacy.html`.
- [x] **`allowBackup`** decidido y documentado (apartado 5).
- [x] **R8** con reglas Capacitor + ML Kit (apartado 4).
- [x] **`versionCode`/`versionName` automáticos** desde `package.json` (apartado 1).
- [x] **AAB de release** compilado con `./gradlew bundleRelease`.

Pendiente sólo en Play Console (acciones manuales del propietario):

1. Cuenta de desarrollador (25 USD único).
2. Crear app y pegar la ficha.
3. Subir el AAB de `release.yml` (o `app-release.aab` local).
4. Cuestionario IARC: esperado **3+ / PEGI 3 / USK 0**.
5. Declaración de datos: **no recopila datos**.
6. Enlazar la política de privacidad.
7. (Recomendado) sustituir las capturas demo por capturas reales.

---

## 7. Flujo recomendado

```text
1. Edita package.json (versión)
2. npm run verify            ← debe estar en verde
3. git commit && git tag v1.1.0 && git push --tags
4. GitHub Actions: release.yml
      verify → sync → keystore → bundleRelease → verifica versión → sube el AAB al Release
5. Descarga el AAB y súbelo a Play Console (o usa el enlace de rollout interno)
```

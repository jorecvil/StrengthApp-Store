# Publicar Strength Tracker 1.1.0 en Google Play

**Fecha:** 2026-10-23  
**Paquete:** `com.strength.app`  
**Versión:** `1.1.0` (`versionCode 10100`)  
**Estado:** AAB firmado con upload key listo. El APK de instalación es de prueba (firma debug). La política de privacidad aún no responde porque GitHub Pages no está activado.

> **Regla de oro:** a Google Play se sube el **AAB**, no el APK. El APK es solo para que instales y pruebes la app en tu móvil.

---

## 0. Archivos preparados

Están en `~/Descargas/StrengthTracker-1.1.0/`:

| Archivo | Uso |
|---|---|
| `StrengthTracker-1.1.0-release.aab` | **Subir a Google Play.** Firmado con la upload key. |
| `StrengthTracker-1.1.0-install-testkey.apk` | Instalar sobre la app existente si estaba firmada con la **test key** (`revision-test.apk`). Mismo `applicationId`. |
| `StrengthTracker-1.1.0-install.apk` | Instalar sobre la app existente si estaba firmada con la **debug key** (`revision.apk`, `fase4.apk`). Mismo `applicationId`. |
| `StrengthTracker-1.1.0-qa-testkey.apk` | Actualizar una QA antigua firmada con la **test key** (`revision-qa.apk`). Paquete `com.strength.app.qa`. |
| `StrengthTracker-1.1.0-qa.apk` | Instalación paralela nueva con firma debug. Paquete `com.strength.app.qa`. |
| `play-store/icon-512x512.png` | Icono de la ficha (512 × 512). |
| `play-store/feature-graphic-1024x500.png` | Gráfico destacado (1024 × 500). |
| `play-store/shot-*.png` | 7 capturas 1080 × 2340. Son capturas demo: sustitúyelas por capturas reales si puedes. |
| `play-store/STORE-LISTING.md` | Textos de la ficha para copiar y pegar. |
| `play-store/PRIVACY.md` | Copia local de la política de privacidad. |
| `SHA256SUMS.txt` | Huellas para comprobar que los archivos no se corrompieron. |

### Firma

- Keystore: `~/.config/strengthapp/strengthapp-upload.jks`
- Alias: `strengthapp`
- Propiedades: `~/.config/strengthapp/upload-key.properties`
- Copia que usa Gradle: `android/keystore.properties` (gitignored)
- Certificado: `CN=Strength Tracker, OU=Mobile, O=StrengthApp, C=ES`
- SHA-256 del certificado: `14:51:14:5C:A1:8F:55:C4:FB:69:F1:8D:59:76:9B:DC:05:F0:5B:45:CC:83:0F:16:2A:53:E0:77:F1:11:9B:54`

> **HAZ COPIA DE SEGURIDAD DE `~/.config/strengthapp/` AHORA.**  
> Guárdala fuera del portátil (USB, gestor de contraseñas, caja fuerte digital). Sin esa clave no podrás subir actualizaciones con la misma identidad. Play App Signing permite recuperar la upload key, pero no conviene depender de ello. No la subas a Git, GitHub, Drive público ni la compartas.

---

## 1. Instalar la app en el móvil

Android solo permite actualizar una app si el APK nuevo tiene **el mismo `applicationId` y la misma clave de firma** que la versión instalada. En Descargas hay dos APKs de instalación con el mismo contenido pero firmadas con claves distintas:

| Si tenías instalado… | Usa este APK |
|---|---|
| `revision-test.apk` | `StrengthTracker-1.1.0-install-testkey.apk` |
| `revision.apk` o `fase4.apk` | `StrengthTracker-1.1.0-install.apk` |
| `revision-qa.apk` | `StrengthTracker-1.1.0-qa-testkey.apk` |
| Nada, o no sabes cuál | Prueba primero `install-testkey.apk`; si falla, `install.apk` |

Pasos:

1. Copia el APK elegido al móvil (cable, Drive, Telegram, etc.).
2. Abre el archivo desde el gestor de archivos.
3. Si Android pregunta, permite “Instalar apps desconocidas” para esa aplicación.
4. Acepta la instalación.

Si sigue fallando:

- **No desinstales todavía.** Abre la app antigua y exporta un backup JSON a Descargas/Drive.
- Desinstala la app antigua.
- Instala `install-testkey.apk` o `install.apk`.
- Importa el backup JSON desde la app nueva.
- También puedes usar `qa-testkey.apk` o `qa.apk`: se instalan como `com.strength.app.qa`, en paralelo, sin tocar la app existente.

Notas:

- Los APKs de instalación **no sirven para Play**. Play usa el AAB firmado con la upload key.
- Cuando instales la versión de Play más adelante, tendrás que desinstalar esta versión de prueba si la firma no coincide. Exporta antes un backup JSON.
- El AAB de Play está firmado con la upload key nueva; no cambies de APK por miedo a la firma de Play. Son cosas distintas: el APK es para probar, el AAB es para publicar.

---

## 2. Activar la política de privacidad (obligatorio)

La URL oficial es:

```text
https://jorecvil.github.io/StrengthApp-Store/privacy.html
```

Ahora mismo devuelve **404** porque GitHub Pages no está activado. Google Play rechazará la ficha si la política no es pública.

1. Abre `https://github.com/jorecvil/StrengthApp-Store/settings/pages`.
2. En **Build and deployment → Source**, elige **GitHub Actions**.
3. Guarda.
4. Ve a `https://github.com/jorecvil/StrengthApp-Store/actions/workflows/pages.yml`.
5. Pulsa **Run workflow** sobre `master`.
6. Espera a que termine en verde.
7. Comprueba en una ventana privada:

```bash
curl -I https://jorecvil.github.io/StrengthApp-Store/privacy.html
```

Debe devolver `HTTP/2 200`. Si sigue en 404, revisa el log del workflow `Deploy GitHub Pages`.

> La política también está en `play-assets/PRIVACY.md` y `docs/privacy.md`. Si cambias una, actualiza la otra y vuelve a desplegar.

---

## 3. Crear la app en Play Console

1. Entra en [Google Play Console](https://play.google.com/console).
2. **Todas las apps → Crear app**.
3. Rellena:
   - **Nombre:** `Strength Tracker`
   - **Idioma predeterminado:** Español (España)
   - **Tipo:** Aplicación
   - **Gratis o de pago:** Gratis
   - **Declaraciones:** acepta las de desarrollador.
4. **Nombre del paquete:** `com.strength.app`.
5. Si Play te ofrece **Play App Signing**, déjalo activado. Google firmará la app final; tu keystore es la *upload key*.
6. Completa la verificación de identidad y el perfil de pagos si aún no lo has hecho.

---

## 4. Ficha de Play Store

Abre **Presencia en Play Store → Ficha principal** y copia los textos de `play-store/STORE-LISTING.md`.

### Textos

- **Nombre:** `Strength Tracker`
- **Descripción corta:** `Entrenamiento de fuerza y 1RM. 100% offline, sin anuncios e importación con IA.`
- **Descripción larga:** copia el bloque de `STORE-LISTING.md`.
- **Categoría:** Salud y estado físico.
- **Etiquetas:** fitness, entrenamiento de fuerza, gimnasio, cuaderno de entrenamiento.
- **Email de contacto:** tu correo de desarrollador.
- **Sitio web:** puedes usar `https://jorecvil.github.io/StrengthApp-Store/` cuando Pages esté activo.
- **Política de privacidad:** `https://jorecvil.github.io/StrengthApp-Store/privacy.html`
- **URL de soporte:** `https://jorecvil.github.io/StrengthApp-Store/prompt-ia.html` (o tu correo).

### Gráficos

| Elemento | Archivo | Requisito |
|---|---|---|
| Icono | `play-store/icon-512x512.png` | 512 × 512 PNG |
| Gráfico destacado | `play-store/feature-graphic-1024x500.png` | 1024 × 500 PNG |
| Capturas de teléfono | `play-store/shot-home.png`, `shot-week.png`, `shot-session.png`, `shot-exercise.png`, `shot-history.png`, `shot-exercise_history.png`, `shot-backups.png` | 2–8 capturas, 1080 × 2340 |

Las capturas actuales usan datos demo. Google no prohíbe datos de ejemplo, pero es mejor que se vean como la app real. Si puedes, genera capturas nuevas desde el APK instalado.

---

## 5. Contenido de la app (App content)

Completa todas las secciones. Respuestas recomendadas y coherentes con la app:

| Sección | Respuesta |
|---|---|
| **Política de privacidad** | URL de arriba, pública y con `200`. |
| **Acceso a la app** | Todas las funciones están disponibles sin inicio de sesión. No hay credenciales. |
| **Anuncios** | No contiene anuncios. |
| **Compras integradas** | No. |
| **Clasificación de contenido** | Cuestionario IARC. Resultado esperado: Todos / PEGI 3 / USK 0. |
| **Público objetivo** | 13+ (no está dirigida a niños). |
| **App de noticias** | No. |
| **App de gobierno** | No. |
| **Funciones financieras** | No. |
| **Salud** | Es una app de fitness/entrenamiento, **no** un dispositivo médico ni da consejo médico. Declara “fitness” si Play te lo pregunta. |
| **Seguridad de los datos** | No se recopilan ni comparten datos. Todo se guarda localmente. |
| **Publicidad y contenido** | Sin anuncios, sin compras, sin contenido generado por usuarios. |

### Data safety: cómo responder

- ¿La app recopila o comparte datos de usuario? **No.**
- ¿Los datos se transmiten fuera del dispositivo? **No** (la IA es on-device; no hay servidores).
- ¿Se venden datos? **No.**
- ¿Se comparten datos con terceros? **No.**
- Datos de entrenamiento: se guardan localmente y el usuario puede exportarlos manualmente. No cuentan como “recopilados” por el desarrollador.
- Puedes indicar que el usuario puede borrar sus datos desinstalando la app o borrando los datos de la aplicación.

> Coherencia: si más adelante añades analítica, cuentas o nube, tendrás que actualizar Data safety y la política.

---

## 6. Subir el AAB: primero a pruebas internas

No subas directamente a producción la primera vez. Usa **Pruebas internas**.

1. En Play Console, entra en **Probar y lanzar → Pruebas internas**.
2. **Crear nueva versión**.
3. Si Play pregunta por la firma, confirma que usarás Play App Signing.
4. Sube `StrengthTracker-1.1.0-release.aab`.
5. Revisa que Play detecte:
   - `com.strength.app`
   - `versionCode 10100`
   - `versionName 1.1.0`
   - SDK objetivo 36
6. Añade **notas de la versión**:
   ```text
   Primera versión de Strength Tracker 1.1.0: importación robusta, catálogos personalizados, estadísticas corregidas, exportación/importación de un día, agenda automática y calendario.
   ```
7. Añade tu correo como tester.
8. Guarda y revisa la versión. Corrige los errores que marque Play.
9. **Iniciar lanzamiento** de pruebas internas.
10. Instala desde el enlace de tester y prueba la app.

### Si tu cuenta es personal y nueva

Google puede exigir **pruebas cerradas con al menos 12 testers durante 14 días** antes de habilitar producción. Play Console te lo indicará en **Producción**. Si aparece:

1. Crea una pista de **Pruebas cerradas**.
2. Sube el mismo AAB.
3. Añade 12 testers reales (correos de Google).
4. Mantén la prueba 14 días.
5. Solicita acceso a producción.

No intentes saltarte este requisito. Si tu cuenta es de organización o ya tiene acceso a producción, puede no aplicar.

---

## 7. Publicar en producción

Cuando la versión de pruebas esté validada:

1. **Probar y lanzar → Producción → Crear nueva versión**.
2. Sube el mismo `StrengthTracker-1.1.0-release.aab` (o promociona la versión de pruebas).
3. Revisa las notas de versión.
4. Confirma países/regiones (puedes empezar con España y ampliar).
5. **Revisar lanzamiento** y corrige los avisos.
6. **Iniciar lanzamiento a producción**.
7. La revisión de Google puede tardar horas o varios días.

No cambies el AAB después de subirlo. Si necesitas corregir algo, sube una versión nueva con `versionCode` mayor.

---

## 8. Comprobar la publicación

- Abre la ficha en Play Store en un dispositivo que no sea tester.
- Instala desde Play y comprueba:
  - arranque sin FOUC;
  - crear semana/sesión/serie;
  - backup y restauración;
  - migración/importación de un backup v3;
  - calendario y agenda;
  - tema claro/oscuro;
  - TalkBack básico.
- Revisa que la política de privacidad siga devolviendo `200`.
- Comprueba que la versión publicada tiene `versionCode 10100`.

---

## 9. Próximas actualizaciones

El `versionCode` se deriva de `package.json`:

```text
versionCode = mayor × 10000 + menor × 100 + parche
1.1.0 → 10100
1.1.1 → 10101
1.2.0 → 10200
```

Para publicar una actualización:

1. Edita `package.json` y sube la versión (por ejemplo `1.1.1`).
2. Ejecuta:
   ```bash
   cd /home/jorecvil/Proyectos/StrengthApp-Store
   npm run android:build
   export JAVA_HOME="$HOME/.local/share/jdk21"
   cd android
   ./gradlew bundleRelease
   ```
3. El AAB queda en `android/app/build/outputs/bundle/release/app-release.aab`.
4. Súbelo a Play Console con notas de versión.
5. No borres `~/.config/strengthapp/` ni `android/keystore.properties`.

Si `Play Console` dice que el `versionCode` ya existe, sube la versión en `package.json` y vuelve a compilar.

### GitHub Actions (opcional)

El workflow `Build Release AAB` usa estos secrets:

- `KEYSTORE_BASE64`: `base64 -w0 ~/.config/strengthapp/strengthapp-upload.jks`
- `KEYSTORE_PASSWORD`: valor de `storePassword` en `~/.config/strengthapp/upload-key.properties`
- `KEY_PASSWORD`: valor de `keyPassword`

Puedes configurarlos con `gh`:

```bash
gh secret set KEYSTORE_BASE64 < <(base64 -w0 ~/.config/strengthapp/strengthapp-upload.jks)
gh secret set KEYSTORE_PASSWORD
gh secret set KEY_PASSWORD
```

Los dos últimos te pedirán el valor de forma interactiva. No los pegues en el chat ni en un archivo del repositorio.

---

## 10. Checklist final antes de pulsar “Enviar”

- [ ] GitHub Pages activo y `privacy.html` devuelve `200`.
- [ ] AAB `StrengthTracker-1.1.0-release.aab` subido (no el APK).
- [ ] Play detecta `com.strength.app`, `10100`, `1.1.0`.
- [ ] Ficha: nombre, descripción corta/larga, icono 512, feature graphic y capturas.
- [ ] Categoría Salud y estado físico.
- [ ] Email de contacto y política de privacidad.
- [ ] Data safety: sin recopilación ni compartición.
- [ ] Anuncios: no. Compras: no.
- [ ] Clasificación IARC completada.
- [ ] Público objetivo 13+.
- [ ] Pruebas internas instaladas y probadas.
- [ ] Si la cuenta es personal nueva: 12 testers / 14 días.
- [ ] Copia de seguridad de `~/.config/strengthapp/` fuera del portátil.
- [ ] No hay secretos en Git (`git status` limpio; `android/keystore.properties` ignorado).

---

## 11. Problemas típicos

| Problema | Causa / solución |
|---|---|
| Play rechaza la política | Pages no activo o URL 404. Activa Pages y verifica `200`. |
| “Version code already used” | Sube `package.json` a `1.1.1` y recompila. |
| “App bundle was signed with the wrong key” | El AAB se firmó con debug. Usa el AAB generado con `~/.config/strengthapp/strengthapp-upload.jks`. |
| “Firma incompatible” al instalar APK | La app instalada usa otra clave. Desinstala o usa `qa.apk`. |
| Play no acepta el APK | Play solo acepta AAB para apps nuevas. Sube el `.aab`. |
| No aparece el enlace de tester | Añade el correo en la pista de pruebas y usa el enlace de “Testers”. |
| La app no abre tras instalar | Comprueba que el APK no está corrupto con `sha256sum -c SHA256SUMS.txt`. |
| Pérdida de datos al cambiar de versión | Exporta backup JSON antes de desinstalar. La migración v4 guarda `__pre_v4`, pero no sustituye a un backup manual. |

---

## 12. Qué no hacer

- No subas `~/.config/strengthapp/` ni `android/keystore.properties` a Git.
- No publiques el APK de instalación como si fuera el de producción.
- No inventes datos en la declaración de seguridad.
- No cambies el `applicationId` (`com.strength.app`).
- No borres la keystore después de subir la primera versión.
- No publiques si la política de privacidad no está online.

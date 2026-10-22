/**
 * Poda los ficheros que Capacitor copia desde `www/` a Android pero que la
 * app nunca carga: el árbol de fuentes `www/js/` (index.html sólo carga
 * `dist/app.js`) y el source map del bundle.
 *
 * Sin esto, cada APK/AAB se lleva ~860 KB muertos y expone el código fuente
 * completo a cualquiera que descomprima el paquete.
 *
 * Se ejecuta siempre después de `npx cap sync android` (ver script `sync` en
 * package.json).
 */
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const publicDir = path.join(root, 'android', 'app', 'src', 'main', 'assets', 'public');

const targets = [
    path.join(publicDir, 'js'),
    path.join(publicDir, 'dist', 'app.js.map')
];

let removed = 0;
for (const target of targets) {
    if (!fs.existsSync(target)) continue;
    fs.rmSync(target, { recursive: true, force: true });
    console.log(`[prune-android-assets] eliminado: ${path.relative(root, target)}`);
    removed += 1;
}

if (removed === 0) console.log('[prune-android-assets] nada que eliminar');

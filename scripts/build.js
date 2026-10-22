const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

// SOURCEMAP=0 → build de release: sin source map para que ni el mapa ni las
// fuentes vayan al APK/AAB (ver scripts/prune-android-assets.js).
const sourcemap = process.env.SOURCEMAP !== '0';

esbuild.build({
    entryPoints: ['www/js/app.js'],
    bundle: true,
    format: 'iife',
    target: ['es2020'],
    outfile: 'www/dist/app.js',
    sourcemap,
    minify: true
}).then(() => {
    if (sourcemap) return;
    const stale = path.join(__dirname, '..', 'www', 'dist', 'app.js.map');
    if (fs.existsSync(stale)) fs.rmSync(stale);
}).catch(() => process.exit(1));

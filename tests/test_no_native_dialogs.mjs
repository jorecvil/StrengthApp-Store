// Fase 2: ninguna llamada a diálogos nativos del navegador en el código de la app.
// Usa ui.confirm / ui.openForm (modales renderizados) en su lugar.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const jsDir = join(root, 'www', 'js');

const DIALOG_RE = /(?<![\w.$])(prompt|confirm|alert)\s*\(/;

function listJsFiles(dir) {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) out.push(...listJsFiles(full));
        else if (entry.name.endsWith('.js')) out.push(full);
    }
    return out;
}

let failures = 0;
for (const file of listJsFiles(jsDir)) {
    const source = readFileSync(file, 'utf8');
    source.split('\n').forEach((line, i) => {
        const stripped = line.replace(/\/\/.*$/, '');
        const match = stripped.match(DIALOG_RE);
        if (match) {
            failures += 1;
            console.error(`  ✗ ${file.replace(root + '/', '')}:${i + 1}: llamada nativa ${match[1]}()`);
        }
    });
}

if (failures > 0) {
    console.error(`Native dialog check failed: ${failures} ocurrencia(s)`);
    process.exit(1);
}
console.log('No native dialog check completed');

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const www = resolve(root, 'www');
const html = readFileSync(resolve(www, 'index.html'), 'utf8');

// T-16: no debe cargar un capacitor.js que no existe; el bridge nativo lo
// inyecta Capacitor y en web la app funciona sin él.
assert.doesNotMatch(html, /src=["']capacitor\.js["']/);

// Todos los assets locales referenciados deben existir en www/.
const refs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
    .map((match) => match[1])
    .filter((ref) => !/^(https?:|data:|#|\/\/)/.test(ref));
for (const ref of refs) {
    assert.equal(existsSync(resolve(www, ref)), true, `asset referenciado inexistente: ${ref}`);
}

// T-22: el tema se aplica antes de pintar y el body no arranca fijo en dark.
assert.doesNotMatch(html, /<body[^>]*class=/);
assert.match(html, /localStorage\.getItem\(['"]strength_app_theme['"]\)/);
assert.match(html, /document\.body\.className\s*=\s*theme/);

console.log(`Assets de index.html: ${refs.length} referencias OK`);

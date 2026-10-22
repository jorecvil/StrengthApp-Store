import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const { APP_VERSION } = await import(new URL('../www/js/config.js', import.meta.url).href);
const app = readFileSync(new URL('../www/js/app.js', import.meta.url), 'utf8');

assert.equal(APP_VERSION, pkg.version, 'APP_VERSION debe coincidir con package.json');
assert.match(app, /APP_VERSION/);
assert.doesNotMatch(app, /Strength Tracker v6\.7/);
console.log(`Versión de la app: ${APP_VERSION} OK`);

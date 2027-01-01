import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const root = resolve('dist');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const assets = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map(m => m[1]);
for (const path of [...assets, '/_headers', '/_routes.json', '/_worker.js/index.js']) {
  if (!existsSync(resolve(root, '.' + path))) throw new Error('Missing release file: ' + path);
}
console.log('Release files verified:', assets.length, 'linked assets');

import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
export const publicFiles = new URL((pkg.woodPublicDirectory || 'public') + '/', root);

import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../', import.meta.url));
const fromBuild = process.argv.includes('--from-build');
const source = fromBuild ? join(repository, 'v3', 'dist-pages') : repository;
const output = fromBuild ? repository : join(repository, 'netlify-dist');

await mkdir(output, { recursive: true });
for (const file of ['index.html', 'favicon.svg']) {
  await copyFile(join(source, file), join(output, file));
}
for (const directory of ['assets', 'legacy']) {
  await cp(join(source, directory), join(output, directory), { recursive: true });
}
const html = await readFile(join(output, 'index.html'), 'utf8');
await mkdir(join(output, 'v3'), { recursive: true });
await writeFile(join(output, 'v3', 'index.html'), html.replace('<head>', '<head><base href="../">'));
if (!fromBuild) {
  // Keep old public tutorial URLs working without copying repository source files.
  await writeFile(join(output, '_redirects'), '/v2 /legacy/ 301\n/v2/ /legacy/ 301\n/v2/* /legacy/:splat 301\n');
}

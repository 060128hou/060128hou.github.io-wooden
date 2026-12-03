import { copyFile, cp, mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('../', import.meta.url));
const fromBuild = process.argv.includes('--from-build');
const source = fromBuild ? join(repository, 'v3', 'dist-pages') : repository;
const output = fromBuild ? repository : join(repository, 'netlify-dist');
const oldIndex = fromBuild ? await readFile(join(output, 'index.html'), 'utf8').catch(e => {
  if (e.code === 'ENOENT') return '';
  throw e;
}) : '';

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

  // Allow the workshop and the assembly viewer on both production and deploy previews.
  const { URL: siteUrl, DEPLOY_URL, DEPLOY_PRIME_URL, SITE_NAME } = process.env;
  const siteAddresses = [
    siteUrl || 'https://woodenpuzzle.com.cn',
    DEPLOY_URL,
    DEPLOY_PRIME_URL,
    SITE_NAME && `https://${SITE_NAME}.netlify.app`,
  ];
  const origins = new Set(siteAddresses.filter(Boolean).map(address => new URL(address).origin));
  const scriptSources = [...origins].flatMap(origin => [`${origin}/assets/`, `${origin}/legacy/`]);
  scriptSources.push('https://static.cloudflareinsights.com');
  await writeFile(join(output, '_headers'), `/*\n  Content-Security-Policy: script-src ${scriptSources.join(' ')}\n`);
}
const entryFiles = htmlText => [...htmlText.matchAll(/(?:href|src)="(?:\.\/)?assets\/(index-[\w-]+\.(?:css|js))"/g)].map(match => match[1]);
const currentFiles = new Set(entryFiles(html));
for (const file of entryFiles(oldIndex)) {
  if (!currentFiles.has(file)) await unlink(join(output, 'assets', file)).catch(e => {
    if (e.code !== 'ENOENT') throw e;
  });
}

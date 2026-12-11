import { readFile, writeFile } from 'node:fs/promises';

const version =
  process.env.RENDER_GIT_COMMIT ||
  process.env.COMMIT_REF ||
  process.env.SOURCE_VERSION ||
  `build-${Date.now()}`;

const swPath = new URL('../public/sw.js', import.meta.url);
const swSource = await readFile(swPath, 'utf8');
const versionedSw = swSource.replace(
  /const APP_VERSION = ['"].*?['"];/,
  `const APP_VERSION = '${version}';`,
);

await writeFile(swPath, versionedSw, 'utf8');
await writeFile(
  new URL('../public/app-version.json', import.meta.url),
  JSON.stringify({ version, updatedAt: new Date().toISOString() }, null, 2) + '\n',
  'utf8',
);

console.log(`Prepared PWA update version: ${version}`);

import { readFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Code-owned layout, never a session cwd or configurable literature data root. */
export const PACKAGE_ROOT = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const manifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
const assetRoot = manifest.literatureWorkbench?.assetRoot;
if (assetRoot !== '.' && assetRoot !== '..') {
  throw new Error('Unsupported literature-workbench package asset layout. Rebuild the portable package.');
}
export const WORKBENCH_ROOT = resolve(PACKAGE_ROOT, assetRoot);
export const BUNDLED_SKILL_ROOT = `${join(WORKBENCH_ROOT, '.agents', 'skills', 'literature-workbench')}${sep}`;

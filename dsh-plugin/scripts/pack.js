import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPackage } from './build-package.js';

try {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--out' || !args[1])) {
    throw new Error('Usage: node scripts/pack.js [--out OUTPUT_DIRECTORY]');
  }
  const output = resolve(args[1] ?? fileURLToPath(new URL('../dist/', import.meta.url)));
  await mkdir(output, { recursive: true });
  const stage = await buildPackage({ outDir: join(output, `package-${randomUUID()}`) });
  // There are no dependencies, downloads, install steps, or consumer build scripts.
  const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', [
    'pack', '--offline', '--ignore-scripts', '--json', '--pack-destination', output,
  ], { cwd: stage, encoding: 'utf8', shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || `npm pack exited ${result.status}`);
  const parsed = JSON.parse(result.stdout);
  const packed = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  if (!packed?.filename || !Array.isArray(packed.files)) throw new Error('Unexpected npm pack JSON result.');
  console.log(JSON.stringify({ directory: stage, tarball: join(output, packed.filename), files: packed.files }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

import { chmod, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkPortablePackage } from './check-package.js';

const sourcePackage = fileURLToPath(new URL('../', import.meta.url));
const sourceWorkbench = resolve(sourcePackage, '..');

// Never recursively copy a checkout, a skill directory, or a local data root.
export const PLUGIN_FILES = Object.freeze([
  'preset.js', 'index.js', 'ui.js', 'human-ui.js', 'authorization.js', 'client.js', 'errors.js', 'policy.js',
  'schemas.js', 'settings.js', 'resources.js', 'project-resources.js',
  'scripts/runtime-paths.js', 'scripts/check-package.js', 'cordis.patch.yml',
  'locale/en.json', 'locale/zh.json', 'icon.svg',
]);
export const WORKBENCH_FILES = Object.freeze([
  'README.md', 'TOOLS.md', 'AGENTS.md', 'bin/literature.py',
  'literature_workbench/__init__.py', 'literature_workbench/core.py',
  'literature_workbench/projects.py', '.agents/skills/literature-workbench/SKILL.md',
]);

async function regularInput(root, relative) {
  let current = root;
  const parts = relative.split('/');
  for (const [index, part] of parts.entries()) {
    current = join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink() || (index === parts.length - 1 ? !info.isFile() : !info.isDirectory())) {
      throw new Error(`Packaging input must be a regular, non-symlinked file: ${relative}`);
    }
  }
  return current;
}

/** Build a fresh installable package. Existing destinations are never overwritten. */
export async function buildPackage({ outDir } = {}) {
  const manifest = JSON.parse(await readFile(join(sourcePackage, 'package.json'), 'utf8'));
  if (manifest.literatureWorkbench?.assetRoot !== '..') {
    throw new Error('Build from the source dsh-plugin directory, not a staged package.');
  }
  const inputs = [
    ...await Promise.all(PLUGIN_FILES.map(async (relative) => [relative, await regularInput(sourcePackage, relative)])),
    ...await Promise.all(WORKBENCH_FILES.map(async (relative) => [relative, await regularInput(sourceWorkbench, relative)])),
  ];
  // DSH caches package metadata by Loader source key even after a linked bundle
  // is replaced. A content-addressed Host entry forces fresh discovery on any
  // payload change, without mutating private caches. Node's separate linked-path
  // cache can still require restarting the existing Host after a linked upgrade.
  const fingerprint = createHash('sha256').update(JSON.stringify(manifest));
  const snapshots = [];
  for (const [relative, input] of inputs) {
    const bytes = await readFile(input);
    fingerprint.update(relative).update('\0').update(bytes);
    snapshots.push([relative, bytes]);
  }
  const entry = `ui-entry-${fingerprint.digest('hex').slice(0, 16)}.js`;
  const patch = snapshots.find(([relative]) => relative === 'cordis.patch.yml')[1].toString('utf8');
  if (patch.split("name: './ui.js'").length !== 2) {
    throw new Error('Expected exactly one UI entry in the source bundle patch.');
  }
  const destination = resolve(outDir ?? join(sourcePackage, 'dist', `package-${manifest.version}-${randomUUID()}`));
  await mkdir(dirname(destination), { recursive: true });
  // A nonrecursive exclusive mkdir also rejects an existing or symlinked target.
  await mkdir(destination);
  for (const [relative, bytes] of snapshots) {
    const target = join(destination, relative);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, relative === 'cordis.patch.yml' ? patch.replace("name: './ui.js'", `name: './${entry}'`) : bytes, { flag: 'wx' });
    await chmod(target, 0o644);
  }
  await writeFile(join(destination, entry), "// Content-addressed Loader entry; see scripts/build-package.js.\nexport * from './ui.js';\n", { flag: 'wx', mode: 0o644 });
  const packedManifest = {
    ...manifest,
    files: [...PLUGIN_FILES, entry, ...WORKBENCH_FILES],
    scripts: { prepack: 'node scripts/check-package.js' },
    literatureWorkbench: { assetRoot: '.' },
  };
  await writeFile(join(destination, 'package.json'), `${JSON.stringify(packedManifest, null, 2)}\n`, { flag: 'wx' });
  await checkPortablePackage(destination);
  return destination;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length && (args.length !== 2 || args[0] !== '--out' || !args[1])) {
      throw new Error('Usage: node scripts/build-package.js [--out NEW_DIRECTORY]');
    }
    console.log(await buildPackage({ outDir: args[1] }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

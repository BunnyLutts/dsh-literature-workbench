import { lstat, readFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Reject source-directory packs and absent/escaping distribution resources. */
export async function checkPortablePackage(packageRoot = fileURLToPath(new URL('../', import.meta.url))) {
  const manifest = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'));
  if (manifest.literatureWorkbench?.assetRoot !== '.') {
    throw new Error('Source checkout is not a portable package. Run npm run bundle (or npm run build, then pack the printed staging directory).');
  }
  for (const required of [
    'bin/literature.py', 'literature_workbench/__init__.py', 'literature_workbench/core.py',
    'literature_workbench/projects.py', 'README.md', 'TOOLS.md', 'AGENTS.md',
    '.agents/skills/literature-workbench/SKILL.md', 'scripts/runtime-paths.js',
  ]) {
    if (!manifest.files?.includes(required)) throw new Error(`Distribution allowlist omits ${required}`);
  }
  for (const relative of ['package.json', ...manifest.files]) {
    if (typeof relative !== 'string' || isAbsolute(relative) || relative.includes('\\')
        || relative.split('/').some((part) => !part || part === '..' || part === '.')) {
      throw new Error(`Invalid distribution path: ${relative}`);
    }
    let current = packageRoot;
    const parts = relative.split('/');
    for (const [index, part] of parts.entries()) {
      current = join(current, part);
      const info = await lstat(current);
      if (info.isSymbolicLink() || (index === parts.length - 1 ? !info.isFile() : !info.isDirectory())) {
        throw new Error(`Distribution resource is not a regular package file: ${relative}`);
      }
    }
  }
  for (const target of Object.values(manifest.exports ?? {})) {
    if (typeof target !== 'string' || !target.startsWith('./') || target.includes('..')) {
      throw new Error('Runtime exports must stay inside the package.');
    }
    if (!target.includes('*') && !manifest.files.includes(target.slice(2))) {
      throw new Error(`Runtime export is not in the distribution allowlist: ${target}`);
    }
  }
  if (!manifest.files.includes(manifest.dsh?.bundle?.patch?.replace(/^\.\//, ''))) {
    throw new Error('Bundle patch is not in the distribution allowlist.');
  }
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await checkPortablePackage();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

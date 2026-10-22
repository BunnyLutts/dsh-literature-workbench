import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildPackage, PLUGIN_FILES, WORKBENCH_FILES } from '../scripts/build-package.js';
import { checkPortablePackage } from '../scripts/check-package.js';
import { BUNDLED_SKILL_ROOT, PACKAGE_ROOT, WORKBENCH_ROOT } from '../scripts/runtime-paths.js';

const repository = fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
const readJSON = (path) => JSON.parse(readFileSync(path, 'utf8'));

function temporary(t) {
  const parent = realpathSync(tmpdir());
  const root = mkdtempSync(join(parent, 'literature-package-test-'));
  t.after(() => {
    // Verify the exact generated absolute target before removing test-only files.
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), parent);
    assert.match(root.slice(parent.length + 1), /^literature-package-test-/);
    rmSync(root, { recursive: true });
  });
  return root;
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 30000, ...options });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout;
}

function filesUnder(root, prefix = '') {
  return readdirSync(root).flatMap((name) => {
    const relative = prefix ? `${prefix}/${name}` : name;
    const info = lstatSync(join(root, name));
    assert.equal(info.isSymbolicLink(), false, relative);
    return info.isDirectory() ? filesUnder(join(root, name), relative) : [relative];
  });
}

test('source runtime roots never depend on session cwd or data configuration', () => {
  assert.equal(PACKAGE_ROOT, join(repository, 'dsh-plugin'));
  assert.equal(WORKBENCH_ROOT, repository);
  assert.equal(BUNDLED_SKILL_ROOT, join(repository, '.agents/skills/literature-workbench') + sep);
  assert.equal(existsSync(join(BUNDLED_SKILL_ROOT, 'SKILL.md')), true);
});

test('source directory cannot accidentally be packed as a portable distribution', async () => {
  await assert.rejects(checkPortablePackage(PACKAGE_ROOT), /npm run bundle/);
});

test('manifest publishes host, UI and localized display-resource exports', () => {
  const manifest = readJSON(join(PACKAGE_ROOT, 'package.json'));
  assert.equal(manifest.version, '0.3.3');
  assert.equal(manifest.exports['.'], './preset.js');
  assert.equal(manifest.exports['./tools'], './index.js');
  assert.equal(manifest.exports['./ui'], './ui.js');
  assert.equal(manifest.exports['./client'], './client.js');
  assert.deepEqual(manifest.dsh.client, { platform: 'web', immediately: true, inject: [] });
  const patch = readFileSync(join(PACKAGE_ROOT, 'cordis.patch.yml'), 'utf8');
  assert.match(patch, /name: '@local\/dsh-literature-workbench\/preset'/);
  assert.match(patch, /name: '\.\/ui\.js'/);
  for (const subpath of ['', '/preset', '/tools', '/ui']) {
    assert.equal(manifest.exports[`.${subpath}/locale/*.json`], './locale/*.json');
    assert.equal(manifest.exports[`.${subpath}/icon`], './icon.svg');
  }
  for (const locale of ['en', 'zh']) {
    const meta = readJSON(join(PACKAGE_ROOT, `locale/${locale}.json`)).meta;
    assert.ok(meta.title.length > 3);
    assert.ok(meta.description.length > 15);
    assert.doesNotMatch(JSON.stringify(meta), /My Decoration|my-plugin|Draws a badge/);
  }
  const svg = readFileSync(join(PACKAGE_ROOT, 'icon.svg'), 'utf8');
  assert.match(svg, /^<svg[^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, /Original geometric artwork/);
  assert.match(svg, /viewBox="0 0 64 64"/);
  assert.doesNotMatch(svg, /<script|<foreignObject|\bon\w+=|href=|url\(/i);
  assert.ok(Buffer.byteLength(svg) < 256 * 1024);
});

function expectedPackageFiles(root) {
  const generated = readJSON(join(root, 'package.json')).files.filter(file => /^ui-entry-[a-f0-9]{16}\.js$/.test(file));
  assert.equal(generated.length, 1, 'Exactly one content-addressed entry is allowed.');
  assert.equal(readFileSync(join(root, generated[0]), 'utf8'), "// Content-addressed Loader entry; see scripts/build-package.js.\nexport * from './ui.js';\n");
  assert.ok(readFileSync(join(root, 'cordis.patch.yml'), 'utf8').includes(`name: './${generated[0]}'`));
  return ['package.json', ...PLUGIN_FILES, generated[0], ...WORKBENCH_FILES].sort();
}

test('fresh staging contains only allowlisted files and refuses existing output', async (t) => {
  const root = temporary(t);
  const output = join(root, 'portable');
  assert.equal(await buildPackage({ outDir: output }), output);
  assert.deepEqual(filesUnder(output).sort(), expectedPackageFiles(output));
  assert.deepEqual(filesUnder(output).filter((path) => path.endsWith('/SKILL.md')), ['.agents/skills/literature-workbench/SKILL.md']);
  assert.doesNotMatch(filesUnder(output).join('\n'), /\.validation|__pycache__|\.pyc|node_modules|\/state\/|\/vault\/|settings\.json|\.env|private/i);
  const manifest = await checkPortablePackage(output);
  assert.equal(manifest.literatureWorkbench.assetRoot, '.');
  assert.deepEqual(Object.keys(manifest.scripts), ['prepack']);
  await assert.rejects(buildPackage({ outDir: output }), { code: 'EEXIST' });
  assert.equal(readFileSync(join(output, 'README.md'), 'utf8'), readFileSync(join(repository, 'README.md'), 'utf8'));
  assert.equal(readFileSync(join(output, 'TOOLS.md'), 'utf8'), readFileSync(join(repository, 'TOOLS.md'), 'utf8'));
});

test('pack command emits a complete tarball without consumer build or install scripts', (t) => {
  const root = temporary(t);
  const result = JSON.parse(run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'bundle', '--', '--out', root], { cwd: PACKAGE_ROOT }));
  assert.equal(dirname(result.tarball), root);
  assert.equal(dirname(result.directory), root);
  assert.equal(existsSync(result.tarball), true);
  assert.deepEqual(result.files.map(file => file.path).sort(), expectedPackageFiles(result.directory));
});

test('installed browser scanner discovers the UI once and excludes host-only subpaths', {
  skip: !process.env.DSH_PNPM_ROOT && 'Set DSH_PNPM_ROOT for the installed scanner contract test.',
}, async () => {
  const pnpmRoot = process.env.DSH_PNPM_ROOT;
  const installed = readdirSync(pnpmRoot).find(name => name.startsWith('@deepseek-ai+dsh-client-modules@'));
  assert.ok(installed);
  const { ClientModuleRegistry } = await import(pathToFileURL(join(pnpmRoot, installed,
    'node_modules/@deepseek-ai/dsh-client-modules/lib/index.js')).href);
  // Exercise metadata discovery without starting a host, installing anything, or
  // mutating the active profile. Only these concrete scanner methods need ctx.
  const scanner = { ctx: { loader: {} }, pkgMeta: new Map() };
  for (const method of ['sourceKey', 'nearestPackage', 'locatePkgJson', 'resolveMeta']) {
    scanner[method] = ClientModuleRegistry.prototype[method].bind(scanner);
  }
  const base = pathToFileURL(join(PACKAGE_ROOT, 'cordis.patch.yml')).href;
  assert.equal(scanner.resolveMeta('@local/dsh-literature-workbench/preset', base), null);
  assert.equal(scanner.resolveMeta('@local/dsh-literature-workbench/tools', base), null);
  const browser = scanner.resolveMeta('./ui.js', base);
  assert.equal(browser.packageName, '@local/dsh-literature-workbench');
  assert.equal(browser.meta.clientPath, join(PACKAGE_ROOT, 'client.js'));
  assert.equal(browser.meta.immediately, true);
});

test('content-addressed entry bypasses the real scanner cache after linked package replacement', {
  skip: !process.env.DSH_PNPM_ROOT && 'Set DSH_PNPM_ROOT for the installed scanner contract test.',
}, async (t) => {
  const root = temporary(t);
  const first = await buildPackage({ outDir: join(root, 'first') });
  const second = await buildPackage({ outDir: join(root, 'second') });
  const entry = readJSON(join(second, 'package.json')).files.find(file => /^ui-entry-[a-f0-9]{16}\.js$/.test(file));
  assert.ok(readJSON(join(first, 'package.json')).files.includes(entry), 'Identical payloads have deterministic entry names.');
  const pnpm = process.env.DSH_PNPM_ROOT;
  const installed = readdirSync(pnpm).find(name => name.startsWith('@deepseek-ai+dsh-client-modules@'));
  const { ClientModuleRegistry } = await import(pathToFileURL(join(pnpm, installed, 'node_modules/@deepseek-ai/dsh-client-modules/lib/index.js')).href);
  let activePackage = first;
  let resolutions = 0;
  const scanner = { pkgMeta: new Map(), ctx: { loader: { internal: {
    version: 'v2',
    resolveSync(_base, { specifier }) {
      resolutions++;
      return { url: pathToFileURL(join(activePackage, specifier)).href };
    },
  } } } };
  for (const method of ['sourceKey', 'nearestPackage', 'locatePkgJson', 'resolveMeta']) {
    scanner[method] = ClientModuleRegistry.prototype[method].bind(scanner);
  }
  const base = pathToFileURL(join(root, 'profile', 'cordis.patch.yml')).href;
  assert.equal(scanner.resolveMeta('./ui.js', base).meta.clientPath, join(first, 'client.js'));
  activePackage = second;
  assert.equal(scanner.resolveMeta('./ui.js', base).meta.clientPath, join(first, 'client.js'), 'Reproduce the old source-key cache despite the replacement.');
  assert.equal(resolutions, 1);
  assert.equal(scanner.resolveMeta(`./${entry}`, base).meta.clientPath, join(second, 'client.js'));
  assert.equal(resolutions, 2);
});

test('actual npm tarball works after extraction without source checkout or matching cwd', async (t) => {
  const root = temporary(t);
  const stage = await buildPackage({ outDir: join(root, 'stage') });
  const packResult = JSON.parse(run(process.platform === 'win32' ? 'npm.cmd' : 'npm', [
    'pack', '--offline', '--json', '--pack-destination', root,
  ], { cwd: stage }));
  const tarballInfo = Array.isArray(packResult) ? packResult[0] : Object.values(packResult)[0];
  assert.ok(tarballInfo?.files, JSON.stringify(packResult));
  assert.deepEqual(tarballInfo.files.map((file) => file.path).sort(), expectedPackageFiles(stage));
  const unpacked = join(root, 'unrelated-installation');
  const workspace = join(root, 'unrelated-session');
  mkdirSync(unpacked);
  mkdirSync(workspace);
  run('tar', ['-xzf', join(root, tarballInfo.filename), '-C', unpacked]);
  const installed = join(unpacked, 'package');
  await checkPortablePackage(installed);

  const verification = `
    import assert from 'node:assert/strict';
    import { readFileSync, existsSync } from 'node:fs';
    import { join, sep } from 'node:path';
    const base = ${JSON.stringify(installed)};
    const paths = await import(${JSON.stringify(pathToFileURL(join(installed, 'scripts/runtime-paths.js')).href)});
    const preset = await import(${JSON.stringify(pathToFileURL(join(installed, 'preset.js')).href)});
    const plugin = await import(${JSON.stringify(pathToFileURL(join(installed, 'index.js')).href)});
    assert.equal(paths.WORKBENCH_ROOT, base);
    assert.equal(preset.WORKBENCH_ROOT, base);
    assert.equal(paths.BUNDLED_SKILL_ROOT, join(base, '.agents/skills/literature-workbench') + sep);
    assert.match(readFileSync(join(paths.BUNDLED_SKILL_ROOT, 'SKILL.md'), 'utf8'), /name: literature-workbench/);
    const definition = preset.createPreset({ root: ${JSON.stringify(join(root, 'data'))} });
    assert.equal(definition.plugins.find(row => row.id === 'literature-skill-filesystem').config.bundledSkillDir, paths.BUNDLED_SKILL_ROOT);
    const toolEntry = definition.plugins.find(row => row.id === 'literature-tools');
    assert.ok(await import(toolEntry.name));
    assert.equal((await import('@local/dsh-literature-workbench/ui')).apply instanceof Function, true);
    const config = plugin.resolveConfig({ root: ${JSON.stringify(join(root, 'data'))} });
    const initialized = await plugin.executeCli(config, 'init', {});
    assert.equal(initialized.ok, true, JSON.stringify(initialized));
    const status = await plugin.executeCli(config, 'status', {}, { readOnly: true });
    assert.equal(status.ok, true, JSON.stringify(status));
    const tools = plugin.createToolDefinitions({}, config);
    for (const path of ['@workbench/README.md', '@workbench/TOOLS.md']) {
      const result = await tools.find(tool => tool.name === 'literature_read').execute({ path, max_chars: 100 }, {
        agent: { session: {} }, callId: 'portable-package-test', signal: new AbortController().signal,
      });
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal(result.data.execution_permitted, false);
    }
    assert.equal(existsSync(join(base, 'literature_workbench/__pycache__')), false);
    console.log('portable runtime verified');
  `;
  // Put the verifier inside the package so self-referencing exports are resolved
  // by its owning manifest, while the actual session cwd is elsewhere.
  const { writeFileSync } = await import('node:fs');
  const verifier = join(installed, 'verify-portable.mjs');
  writeFileSync(verifier, verification);
  assert.match(run(process.execPath, [verifier], { cwd: workspace }), /portable runtime verified/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSkillFile } from '../ui.js';

const root = new URL('..', import.meta.url).pathname;

test('npm pack produces a small self-contained bundle that runs from a tarball', async () => {
  const destination = await mkdtemp(join(tmpdir(), 'lw-pack-'));
  const output = execFileSync('npm', ['pack', '--pack-destination', destination, '--json'], { cwd: root, encoding: 'utf8', env: { ...process.env, npm_config_dry_run: 'false' } });
  const parsed = JSON.parse(output);
  const info = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  const files = info.files.map((file) => file.path).sort();

  for (const required of ['core.js', 'paper-template.js', 'auto-reading.js', 'ui.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'package.json', 'skill/literature-workbench/SKILL.md', 'README.md', 'locale/en.json', 'locale/zh.json']) {
    assert.ok(files.includes(required), `bundle is missing ${required}`);
  }
  for (const file of files) {
    assert.ok(!/^(tests|scripts|docs|dist|node_modules)\//.test(file), `bundle must not contain ${file}`);
  }

  const tarball = join(destination, info.filename);
  const extraction = await mkdtemp(join(tmpdir(), 'lw-extract-'));
  execFileSync('tar', ['-xzf', tarball, '-C', extraction]);
  const packageRoot = join(extraction, 'package');

  const ui = await import(pathToFileURL(join(packageRoot, 'ui.js')).href);
  assert.equal(typeof ui.apply, 'function');
  assert.equal(typeof ui.createCommand, 'function');
  const core = await import(pathToFileURL(join(packageRoot, 'core.js')).href);
  assert.equal(typeof core.createService, 'function');

  const client = await readFile(join(packageRoot, 'client.js'), 'utf8');
  assert.match(client, /window\.__ModuleLoader__\.load/);
  assert.match(client, /@bunnylutts\/dsh-literature-workbench/);
  assert.match(client, /literature-workbench\.rpc/);

  const skill = parseSkillFile(await readFile(join(packageRoot, 'skill/literature-workbench/SKILL.md'), 'utf8'));
  assert.equal(skill.name, 'literature-workbench');
  assert.match(skill.content, /literature_save_paper/);

  const patch = await readFile(join(packageRoot, 'cordis.patch.yml'), 'utf8');
  assert.match(patch, /\.\/ui\.js/);
});

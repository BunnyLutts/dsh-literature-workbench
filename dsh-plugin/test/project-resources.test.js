import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createToolDefinitions, resolveConfig } from '../index.js';
import { PROJECT_MANIFEST, PROJECT_MANIFEST_MAX_BYTES, PROJECT_MAX_FILES } from '../project-resources.js';

const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');

function fixture(t) {
  mkdirSync(validation, { recursive: true });
  const root = mkdtempSync(join(validation, 'project-context-'));
  const alpha = join(root, 'workspace-alpha');
  const beta = join(root, 'workspace-beta');
  const library = join(root, 'shared-library');
  for (const path of [join(alpha, 'docs'), join(alpha, 'src'), beta, library]) mkdirSync(path, { recursive: true });
  writeFileSync(join(alpha, 'README.md'), 'PRIVATE_ALPHA_README_NOT_AUTOMATICALLY_LOADED');
  writeFileSync(join(beta, 'README.md'), 'PRIVATE_BETA_README_NOT_AUTOMATICALLY_LOADED');
  writeFileSync(join(alpha, 'docs', 'question.md'), 'A😀中 project-alpha source.');
  writeFileSync(join(alpha, 'src', 'model.py'), 'raise RuntimeError("TEXT ONLY: must not execute")\n');
  writeFileSync(join(alpha, 'pyproject.toml'), '[project]\nname="alpha"\n');
  writeFileSync(join(alpha, 'CITATION.cff'), 'cff-version: 1.2.0\n');
  const alphaManifest = {
    project_id: 'alpha', name: 'Project Alpha', research_question: 'How does alpha retrieval work?',
    keywords: ['retrieval'], exclusions: ['unrelated'],
    context_files: ['README.md', 'docs/question.md', 'src/model.py', 'pyproject.toml', 'CITATION.cff'],
  };
  const betaManifest = { project_id: 'beta', name: 'Project Beta', research_question: 'How does beta differ?' };
  const manifest = (base, value) => writeFileSync(join(base, PROJECT_MANIFEST), typeof value === 'string' ? value : JSON.stringify(value));
  manifest(alpha, alphaManifest);
  manifest(beta, betaManifest);
  t.after(() => {
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), validation);
    assert.match(root.slice(validation.length + 1), /^project-context-/);
    rmSync(root, { recursive: true });
  });
  const calls = [];
  let serviceCalls = 0;
  const ctx = { get: (name) => {
    serviceCalls += 1;
    if (name === 'sandboxPolicy') return { resolve: () => ({ mode: 'read-only', workspaceRoot: beta }) };
    throw new Error('Project reads must not call a skill/directory/approval service.');
  } };
  const makeRead = (projectRoots = { alpha }) => {
    const defs = createToolDefinitions(ctx, { root: library, projectRoots }, {
      runCli: async (action, args, options) => { calls.push({ action, args, options }); return { ok: true, data: {} }; },
    });
    return (path, options = {}, cwd = beta) => defs.find((tool) => tool.name === 'literature_read').execute({ path, ...options }, {
      agent: { session: { header: { cwd } } }, callId: 'project-doc', signal: new AbortController().signal,
    });
  };
  return {
    root, alpha, beta, library, alphaManifest, betaManifest, manifest, calls, makeRead,
    read: makeRead(), serviceCalls: () => serviceCalls,
  };
}

test('current project context returns only minimal descriptor, allowlist and hash without source reads', async (t) => {
  const f = fixture(t);
  const result = await f.read('@project/context');
  assert.equal(result.ok, true, JSON.stringify(result));
  const context = JSON.parse(result.data.text);
  assert.equal(context.descriptor.project_id, 'beta');
  assert.equal(context.descriptor.name, 'Project Beta');
  assert.deepEqual(context.allowed_files, ['README.md']);
  assert.match(context.manifest_sha256, /^[a-f0-9]{64}$/);
  assert.equal(result.data.manifest_sha256, context.manifest_sha256);
  assert.equal(result.data.source_scope, 'session-workspace');
  assert.equal(result.data.read_only, true);
  assert.equal(JSON.stringify(result).includes('PRIVATE_BETA'), false);
  assert.equal(JSON.stringify(result).includes(f.root), false);
  assert.equal(f.calls.length, 0);
  assert.equal(f.serviceCalls(), 0, 'No workingDirectory.ensure or other service with possible side effects.');
});

test('workspace Beta and configured Alpha are distinct explicit source contexts', async (t) => {
  const f = fixture(t);
  const alpha = await f.read('@projects/alpha/context');
  assert.equal(alpha.ok, true, JSON.stringify(alpha));
  assert.equal(JSON.parse(alpha.data.text).descriptor.project_id, 'alpha');
  assert.equal(alpha.data.source_scope, 'host-configured-project');
  assert.equal(alpha.data.mapped_project_id, 'alpha');
  assert.equal(JSON.stringify(alpha).includes('PRIVATE_ALPHA'), false);
  assert.equal((await f.read('@project/README.md')).data.text, 'PRIVATE_BETA_README_NOT_AUTOMATICALLY_LOADED');
  assert.equal((await f.read('@projects/alpha/README.md')).data.text, 'PRIVATE_ALPHA_README_NOT_AUTOMATICALLY_LOADED');
  assert.equal(JSON.parse((await f.read('@project/context', {}, f.alpha)).data.text).descriptor.project_id, 'alpha');
  assert.equal(f.calls.length, 0);
  assert.equal(f.serviceCalls(), 0);
});

test('library writer workspace can inspect explicitly mapped project without changing cwd or permissions', async (t) => {
  const f = fixture(t);
  const own = await f.read('@project/context', {}, f.library);
  assert.equal(own.ok, true);
  assert.equal(JSON.parse(own.data.text).descriptor, null);
  const selected = await f.read('@projects/alpha/docs/question.md', { offset: 1, max_chars: 2 }, f.library);
  assert.equal(selected.ok, true, JSON.stringify(selected));
  assert.equal(selected.data.text, '😀中');
  assert.equal(selected.data.execution_permitted, false);
  assert.equal(selected.data.truncated, true);
  assert.equal(selected.data.next_offset, 3);
  assert.equal(f.serviceCalls(), 0);
});

test('missing manifest never infers project identity from directory name and only permits README', async (t) => {
  const f = fixture(t);
  const plain = join(f.root, 'alpha');
  mkdirSync(plain);
  writeFileSync(join(plain, 'README.md'), 'An explicitly selected README.');
  writeFileSync(join(plain, 'other.md'), 'Must not scan or disclose.');
  const context = await f.read('@project/context', {}, plain);
  assert.equal(context.ok, true);
  const value = JSON.parse(context.data.text);
  assert.equal(value.descriptor, null);
  assert.equal(value.manifest_sha256, null);
  assert.deepEqual(value.allowed_files, ['README.md']);
  assert.equal((await f.read('@project/README.md', {}, plain)).ok, true);
  assert.equal((await f.read('@project/other.md', {}, plain)).error.code, 'PROJECT_RESOURCE_NOT_ALLOWED');
});

test('manifest explicit file list is authoritative and source code is text only', async (t) => {
  const f = fixture(t);
  f.manifest(f.alpha, { ...f.alphaManifest, context_files: ['src/model.py', 'pyproject.toml', 'CITATION.cff'] });
  assert.equal((await f.read('@projects/alpha/README.md')).error.code, 'PROJECT_RESOURCE_NOT_ALLOWED');
  for (const file of ['src/model.py', 'pyproject.toml', 'CITATION.cff']) {
    const result = await f.read(`@projects/alpha/${file}`);
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.data.execution_permitted, false);
    assert.equal(result.data.read_only, true);
  }
  assert.equal(f.calls.length, 0);
});

test('unconfigured project names and absent original workspace fail without directory fallback', async (t) => {
  const f = fixture(t);
  for (const path of ['@projects/beta/context', '@projects/unknown/README.md', '@projects/../README.md']) {
    assert.equal((await f.read(path)).error.code, 'PROJECT_NOT_CONFIGURED');
  }
  const defs = createToolDefinitions({}, { root: f.library });
  const result = await defs.find((tool) => tool.name === 'literature_read').execute({ path: '@project/context' }, {
    agent: { session: {} }, callId: 'missing-original', signal: new AbortController().signal,
  });
  assert.equal(result.error.code, 'PROJECT_CONTEXT_UNAVAILABLE');
  assert.equal((await f.read('@project/context', {}, 'relative-workspace')).error.code, 'PROJECT_CONTEXT_UNAVAILABLE');
});

test('project namespace denies traversal, hidden files, credential names, encodings and binary suffixes', async (t) => {
  const f = fixture(t);
  for (const resource of [
    '../README.md', 'docs/../../README.md', '/etc/passwd.txt', 'docs\\question.md',
    '%2e%2e/README.md', '.env.txt', '.literature-project.json', '.git/config.json',
    'credentials.json', 'api-key.txt', 'tokens.md', 'image.png', 'data.sqlite',
  ]) {
    const result = await f.read(`@project/${resource}`);
    assert.equal(result.ok, false, resource);
  }
  assert.equal(f.calls.length, 0);
});

test('project manifest requires valid bounded fields and no undocumented directory or secret controls', async (t) => {
  const f = fixture(t);
  const invalid = [
    'not json', '[]', { project_id: 'alpha', name: 'Missing question' },
    { ...f.alphaManifest, project_id: '../alpha' },
    { ...f.alphaManifest, name: '  ' },
    { ...f.alphaManifest, projectRoots: { alpha: '/private' } },
    { ...f.alphaManifest, keywords: [17] },
    { ...f.alphaManifest, research_question: 'Spoof\u202equestion' },
    { ...f.alphaManifest, context_files: ['README.md', 'README.md'] },
    { ...f.alphaManifest, context_files: ['../other.md'] },
    { ...f.alphaManifest, context_files: ['credentials.json'] },
    { ...f.alphaManifest, context_files: Array.from({ length: PROJECT_MAX_FILES + 1 }, (_, n) => `file-${n}.md`) },
  ];
  for (const value of invalid) {
    f.manifest(f.alpha, value);
    const result = await f.read('@projects/alpha/context');
    assert.equal(result.ok, false, JSON.stringify(value));
    assert.equal(result.error.code, 'PROJECT_MANIFEST_INVALID');
  }
  f.manifest(f.alpha, ' '.repeat(PROJECT_MANIFEST_MAX_BYTES + 1));
  assert.equal((await f.read('@projects/alpha/context')).error.code, 'RESOURCE_TOO_LARGE');
});

test('mapped project identity must match its explicit manifest, not a saved-library guess', async (t) => {
  const f = fixture(t);
  const read = f.makeRead({ alpha: f.beta });
  assert.equal((await read('@projects/alpha/context')).error.code, 'PROJECT_ID_MISMATCH');
  assert.equal((await read('@projects/alpha/README.md')).error.code, 'PROJECT_ID_MISMATCH');
});

test('trusted configured root alias is accepted but source and manifest symlinks are rejected', {
  skip: process.platform === 'win32' && 'POSIX symlink fixtures',
}, async (t) => {
  const f = fixture(t);
  const alias = join(f.root, 'alpha-alias');
  symlinkSync(f.alpha, alias, 'dir');
  assert.equal((await f.makeRead({ alpha: alias })('@projects/alpha/context')).ok, true);
  symlinkSync(join(f.beta, 'README.md'), join(f.alpha, 'linked.md'));
  symlinkSync(f.beta, join(f.alpha, 'linked-directory'), 'dir');
  f.manifest(f.alpha, { ...f.alphaManifest, context_files: ['linked.md', 'linked-directory/README.md'] });
  for (const file of ['linked.md', 'linked-directory/README.md']) {
    const result = await f.read(`@projects/alpha/${file}`);
    assert.equal(result.error.code, 'RESOURCE_PATH_DENIED');
    assert.equal(JSON.stringify(result).includes('PRIVATE_BETA'), false);
  }
  const linkedManifestRoot = join(f.root, 'manifest-symlink');
  mkdirSync(linkedManifestRoot);
  symlinkSync(join(f.beta, PROJECT_MANIFEST), join(linkedManifestRoot, PROJECT_MANIFEST));
  assert.equal((await f.read('@project/context', {}, linkedManifestRoot)).error.code, 'RESOURCE_PATH_DENIED');
});

test('project source reads are bounded UTF-8 regular files and context obeys pagination', async (t) => {
  const f = fixture(t);
  writeFileSync(join(f.alpha, 'large.txt'), Buffer.alloc(1024 * 1024 + 1, 65));
  writeFileSync(join(f.alpha, 'binary.txt'), Buffer.from([65, 0, 66]));
  writeFileSync(join(f.alpha, 'invalid.txt'), Buffer.from([0xff]));
  mkdirSync(join(f.alpha, 'directory.md'));
  f.manifest(f.alpha, { ...f.alphaManifest, context_files: ['large.txt', 'binary.txt', 'invalid.txt', 'directory.md', 'absent.md'] });
  for (const [file, code] of [
    ['large.txt', 'RESOURCE_TOO_LARGE'], ['binary.txt', 'RESOURCE_ENCODING'],
    ['invalid.txt', 'RESOURCE_ENCODING'], ['directory.md', 'RESOURCE_PATH_DENIED'], ['absent.md', 'RESOURCE_NOT_FOUND'],
  ]) assert.equal((await f.read(`@projects/alpha/${file}`)).error.code, code);
  const context = await f.read('@projects/alpha/context', { max_chars: 10 });
  assert.equal(context.ok, true);
  assert.equal(Array.from(context.data.text).length, 10);
  assert.equal(context.data.truncated, true);
  assert.equal(context.data.next_offset, 10);
});

test('host projectRoots are strict, frozen, private config rather than model or persisted fields', () => {
  const config = resolveConfig({ projectRoots: { alpha: '/explicit/project-alpha' } });
  assert.equal(config.projectRoots.alpha, '/explicit/project-alpha');
  assert.equal(Object.isFrozen(config.projectRoots), true);
  for (const projectRoots of [null, [], { Alpha: '/absolute' }, { '../alpha': '/absolute' }, { alpha: './relative' }, { alpha: '/bad\u0000path' }]) {
    assert.throws(() => resolveConfig({ projectRoots }), { code: 'INVALID_CONFIG' });
  }
});

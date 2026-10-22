import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createToolDefinitions } from '../index.js';
import { RESOURCE_MAX_BYTES, RESOURCE_SKILLS } from '../resources.js';

const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
const context = () => ({ agent: { session: {} }, callId: 'resources-test', signal: new AbortController().signal });

function fixture(t, { baseOverride, invocation = true, resourceKind = 'directory' } = {}) {
  mkdirSync(validation, { recursive: true });
  const root = mkdtempSync(join(validation, 'resources-test-'));
  const base = join(root, 'skill');
  mkdirSync(join(base, 'static/core'), { recursive: true });
  mkdirSync(join(base, 'scripts'), { recursive: true });
  writeFileSync(join(base, 'SKILL.md'), 'Fixture skill instruction.');
  writeFileSync(join(base, 'manifest.yaml'), 'workflow: fixture\n');
  writeFileSync(join(base, 'static/core/tools.md'), 'A😀中B');
  writeFileSync(join(base, 'scripts/example.py'), 'print("READ ONLY, MUST NOT EXECUTE")\n');
  t.after(() => {
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), validation);
    assert.match(root.slice(validation.length + 1), /^resources-test-/);
    rmSync(root, { recursive: true });
  });
  const lookups = [];
  const cliCalls = [];
  const getDefinition = (name) => ({
    name, description: 'Test', provider: 'fixture-provider', source: 'custom',
    invocation: { modelInvocable: invocation, userInvocable: true },
    resourceBase: resourceKind === 'directory' ? { kind: 'directory', path: baseOverride ?? base }
      : { kind: resourceKind, url: 'https://example.invalid/resources' },
  });
  const services = {
    skills: {
      list: async (lookup) => { lookups.push(lookup); return RESOURCE_SKILLS.map(getDefinition); },
      get: async (name, lookup) => { lookups.push(lookup); return getDefinition(name); },
    },
    workingDirectory: { ensure: async (agent, signal) => { assert.ok(agent); assert.ok(signal); return root; } },
  };
  const ctx = { get: (key) => services[key] };
  const defs = createToolDefinitions(ctx, { root }, { runCli: async (...args) => { cliCalls.push(args); return { ok: true, data: {} }; } });
  const read = (args, exec = context()) => defs.find((d) => d.name === 'literature_read').execute(args, exec);
  return { root, base, services, ctx, lookups, cliCalls, read };
}

test('fixed workbench docs read code-parent files, never configurable data root', async (t) => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'README.md'), 'WRONG DATA ROOT DOCUMENT');
  for (const path of ['@workbench/README.md', '@workbench/TOOLS.md']) {
    const result = await f.read({ path, max_chars: 100 });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.data.path, path);
    assert.equal(result.data.text.includes('WRONG DATA ROOT DOCUMENT'), false);
    assert.equal(result.data.execution_permitted, false);
    assert.equal(result.data.untrusted_content, true);
    assert.equal(JSON.stringify(result.data).includes(f.root), false);
  }
  assert.equal(f.cliCalls.length, 0);
});

test('skill reference lookup mirrors host scope and Unicode pagination', async (t) => {
  const f = fixture(t);
  const exec = context();
  const result = await f.read({ path: '@skills/nature-academic-search/static/core/tools.md', offset: 1, max_chars: 2 }, exec);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.data.text, '😀中');
  assert.equal(result.data.total_chars, 4);
  assert.equal(result.data.next_offset, 3);
  assert.equal(result.data.truncated, true);
  assert.equal(result.data.skill, 'nature-academic-search');
  assert.equal(result.data.resource_kind, 'skill-documentation');
  assert.equal(result.data.execution_permitted, false);
  assert.match(result.data.sha256, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(result.data).includes(f.base), false);
  assert.equal(f.lookups.length, 2);
  assert.equal(f.lookups[0].scope, exec.agent);
  assert.equal(f.lookups[0].cwd, f.root);
  assert.equal(f.lookups[0].signal, exec.signal);
  assert.equal(f.cliCalls.length, 0);
});

test('all allowlisted skills can read SKILL/manifest/script text without execution', async (t) => {
  const f = fixture(t);
  for (const name of RESOURCE_SKILLS) {
    for (const resource of ['SKILL.md', 'manifest.yaml', 'scripts/example.py']) {
      const result = await f.read({ path: `@skills/${name}/${resource}` });
      assert.equal(result.ok, true, `${name}/${resource}: ${JSON.stringify(result)}`);
      assert.equal(result.data.execution_permitted, false);
    }
  }
  assert.equal(f.cliCalls.length, 0);
});

test('default resource page matches CLI 20000-character convention', async (t) => {
  const f = fixture(t);
  writeFileSync(join(f.base, 'long.txt'), '中'.repeat(25000));
  const result = await f.read({ path: '@skills/nature-reader/long.txt' });
  assert.equal(result.ok, true);
  assert.equal(result.data.text.length, 20000);
  assert.equal(result.data.total_chars, 25000);
  assert.equal(result.data.next_offset, 20000);
});

test('unknown namespaces, skill names, workbench files, and unsafe resource paths fail before lookup', async (t) => {
  const f = fixture(t);
  const paths = [
    '@private/secret.md', '@workbench/package.json', '@workbench/../README.md',
    '@skills/not-allowlisted/SKILL.md', '@skills/nature-reader', '@skills/nature-reader/',
    '@skills/nature-reader/../secret.md', '@skills/nature-reader/refs/../../secret.md',
    '@skills/nature-reader//etc/passwd.txt', '@skills/nature-reader/refs\\secret.md',
    '@skills/nature-reader/%2e%2e/secret.md', '@skills/nature-reader/file.md?secret',
    '@skills/nature-reader/.env.md', '@skills/nature-reader/credentials.json',
    '@skills/nature-reader/api-key.txt', '@skills/nature-reader/refs/tokens.md',
    '@skills/nature-reader/image.png', '@skills/nature-reader/library.sqlite',
    '@skills/nature-reader/refs/hidden\u0000.md',
  ];
  for (const path of paths) {
    const result = await f.read({ path });
    assert.equal(result.ok, false, path);
  }
  assert.equal(f.lookups.length, 0);
  assert.equal(f.cliCalls.length, 0);
});

test('missing/non-invocable/non-directory host skill providers fail closed without path fallback', async (t) => {
  const f = fixture(t);
  for (const services of [
    {}, { skills: {} },
    { ...f.services, skills: { list: async () => [], get: async () => undefined } },
    { ...f.services, skills: { list: async () => { throw new Error('/private/absolute/root'); }, get: async () => undefined } },
  ]) {
    const defs = createToolDefinitions({ get: (key) => services[key] }, {}, {
      runCli: async () => { throw new Error('must not use CLI fallback'); },
    });
    const result = await defs.find((d) => d.name === 'literature_read').execute({ path: '@skills/nature-reader/SKILL.md' }, context());
    assert.equal(result.ok, false);
    assert.equal(result.error.message.includes('/private/absolute/root'), false);
  }
  const disabled = fixture(t, { invocation: false });
  assert.equal((await disabled.read({ path: '@skills/nature-reader/SKILL.md' })).error.code, 'SKILL_UNAVAILABLE');
  const virtual = fixture(t, { resourceKind: 'url' });
  assert.equal((await virtual.read({ path: '@skills/nature-reader/SKILL.md' })).error.code, 'SKILL_RESOURCE_UNAVAILABLE');
});

test('trusted provider root alias works but descendant file and directory symlinks do not', {
  skip: process.platform === 'win32' && 'POSIX symlink fixture',
}, async (t) => {
  const f = fixture(t);
  const alias = join(f.root, 'installed-skill-alias');
  symlinkSync(f.base, alias, 'dir');
  const originalGet = f.services.skills.get;
  f.services.skills.get = async (...args) => ({ ...(await originalGet(...args)), resourceBase: { kind: 'directory', path: alias } });
  assert.equal((await f.read({ path: '@skills/nature-reader/SKILL.md' })).ok, true);
  mkdirSync(join(f.root, 'private'));
  writeFileSync(join(f.root, 'private', 'secret.md'), 'never disclose');
  symlinkSync(join(f.root, 'private', 'secret.md'), join(f.base, 'linked.md'));
  symlinkSync(join(f.root, 'private'), join(f.base, 'linked-dir'), 'dir');
  for (const resource of ['linked.md', 'linked-dir/secret.md']) {
    const result = await f.read({ path: `@skills/nature-reader/${resource}` });
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'RESOURCE_PATH_DENIED');
    assert.equal(JSON.stringify(result).includes('never disclose'), false);
  }
});

test('missing, oversized, invalid UTF-8, binary, and nonregular text resources fail explicitly', async (t) => {
  const f = fixture(t);
  writeFileSync(join(f.base, 'large.md'), Buffer.alloc(RESOURCE_MAX_BYTES + 1, 65));
  writeFileSync(join(f.base, 'invalid.txt'), Buffer.from([0xff, 0xfe]));
  writeFileSync(join(f.base, 'binary.txt'), Buffer.from([65, 0, 66]));
  mkdirSync(join(f.base, 'directory.md'));
  for (const [resource, code] of [
    ['absent.md', 'RESOURCE_NOT_FOUND'], ['large.md', 'RESOURCE_TOO_LARGE'],
    ['invalid.txt', 'RESOURCE_ENCODING'], ['binary.txt', 'RESOURCE_ENCODING'],
    ['directory.md', 'RESOURCE_PATH_DENIED'],
  ]) {
    const result = await f.read({ path: `@skills/nature-reader/${resource}` });
    assert.equal(result.ok, false, resource);
    assert.equal(result.error.code, code, resource);
  }
});

test('namespace read obeys same argument validation and cancellation before filesystem lookup', async (t) => {
  const f = fixture(t);
  for (const args of [
    { path: '@workbench/README.md', paper_id: 'p-test' },
    { path: '@workbench/README.md', offset: -1 },
    { path: '@workbench/README.md', max_chars: 50001 },
    { path: '@workbench/README.md', root: '/tmp' },
  ]) assert.equal((await f.read(args)).error.code, 'INVALID_ARGUMENT');
  const exec = context();
  const aborter = new AbortController();
  aborter.abort();
  assert.equal((await f.read({ path: '@skills/nature-reader/SKILL.md' }, { ...exec, signal: aborter.signal })).error.code, 'CANCELLED');
  assert.equal(f.lookups.length, 0);
});

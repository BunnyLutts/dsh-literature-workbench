import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createToolDefinitions } from '../index.js';
import { effectiveConfig, readSettings } from '../settings.js';

const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');

function fixture(t, { approval = 'allowed-once', policy = null } = {}) {
  mkdirSync(validation, { recursive: true });
  const base = mkdtempSync(join(validation, 'setup-test-'));
  t.after(() => {
    assert.equal(realpathSync(base), base);
    assert.equal(dirname(base), validation);
    assert.match(base.slice(validation.length + 1), /^setup-test-/);
    rmSync(base, { recursive: true });
  });
  const workspace = join(base, 'workspace');
  const library = join(workspace, 'library');
  const vault = join(workspace, 'MyVault');
  mkdirSync(library, { recursive: true });
  mkdirSync(join(vault, '.obsidian'), { recursive: true });
  const calls = [];
  const requests = [];
  const services = {
    sandboxPolicy: { resolve: () => policy ?? { mode: 'workspace-write', workspaceRoot: workspace } },
    approval: {
      request: async (request) => {
        requests.push(request);
        return typeof approval === 'function' ? approval(request) : approval;
      },
    },
  };
  const ctx = { get: (key) => services[key] };
  const defs = createToolDefinitions(ctx, { root: library }, {
    runCli: async (action, args) => {
      calls.push({ action, args });
      if (action === 'init') {
        return { ok: true, data: { initialized: true, root: library, vault_mode: 'attached', vault } };
      }
      return { ok: true, data: { saved: true, action } };
    },
  });
  return {
    base, workspace, library, vault, calls, requests, defs,
    tool: (name) => defs.find((definition) => definition.name === name),
    exec: () => ({ agent: { session: { header: { cwd: workspace } } }, callId: 'setup-call', signal: new AbortController().signal }),
  };
}

test('setup without arguments only initializes and needs no approval', async (t) => {
  const f = fixture(t);
  const result = await f.tool('literature_setup').execute({}, f.exec());
  assert.equal(result.ok, true);
  assert.deepEqual(f.calls.map((call) => call.action), ['init']);
  assert.equal(f.requests.length, 0);
  assert.equal(result.data.approval, 'unchanged');
  assert.equal(result.data.settings_path, join(f.library, 'settings.json'));
});

test('setup with a vault asks for real approval then persists and initializes', async (t) => {
  const f = fixture(t);
  const result = await f.tool('literature_setup').execute({ vault: f.vault }, f.exec());
  assert.equal(result.ok, true);
  assert.deepEqual(f.calls.map((call) => call.action), ['save-settings', 'init']);
  assert.deepEqual(f.calls[0].args, { vault: f.vault });
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].toolName, 'literature_setup');
  assert.match(f.requests[0].reason, /Document vault: /);
  assert.ok(f.requests[0].reason.includes(f.vault));
  assert.match(f.requests[0].reason, /settings\.json/);
  assert.match(f.requests[0].reason, /does not grant filesystem permissions/);
  assert.equal(result.data.approval, 'allowed-once');
  assert.equal(result.data.configured_vault, f.vault);
  assert.equal(result.data.obsidian_vault_detected, true);
});

test('setup reports a missing .obsidian marker without inventing one', async (t) => {
  const f = fixture(t);
  const plain = join(f.workspace, 'PlainFolder');
  mkdirSync(plain);
  const result = await f.tool('literature_setup').execute({ vault: plain }, f.exec());
  assert.equal(result.ok, true);
  assert.equal(result.data.obsidian_vault_detected, false);
  assert.match(f.requests[0].reason, /no \.obsidian folder/);
});

for (const [label, outcome, code] of [
  ['rejected', 'rejected', 'APPROVAL_DENIED'],
  ['cancelled', 'cancelled', 'APPROVAL_DENIED'],
  ['true instead of allowed-once', true, 'APPROVAL_DENIED'],
  ['null', null, 'APPROVAL_DENIED'],
]) {
  test(`setup does not persist when approval is ${label}`, async (t) => {
    const f = fixture(t, { approval: outcome });
    const result = await f.tool('literature_setup').execute({ vault: f.vault }, f.exec());
    assert.equal(result.ok, false);
    assert.equal(result.error.code, code);
    assert.equal(f.calls.length, 0, 'no CLI write may happen without approval');
  });
}

test('setup fails before prompting when no live approval service exists', async (t) => {
  const f = fixture(t);
  const ctx = { get: (key) => key === 'sandboxPolicy'
    ? { resolve: () => ({ mode: 'workspace-write', workspaceRoot: f.workspace }) } : undefined };
  const defs = createToolDefinitions(ctx, { root: f.library }, {
    runCli: async (action) => { f.calls.push({ action, args: {} }); return { ok: true, data: {} }; },
  });
  const result = await defs.find((d) => d.name === 'literature_setup').execute({ vault: f.vault }, f.exec());
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'APPROVAL_UNAVAILABLE');
  assert.equal(f.calls.length, 0);
});

test('setup refuses a read-only session before asking a human', async (t) => {
  const f = fixture(t, { policy: { mode: 'read-only', workspaceRoot: f => f } });
  const result = await f.tool('literature_setup').execute({ vault: f.vault }, f.exec());
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'FS_SANDBOX_DENIED');
  assert.equal(f.requests.length, 0);
  assert.equal(f.calls.length, 0);
});

test('setup refuses a vault outside the writable workspace before asking a human', async (t) => {
  const f = fixture(t);
  const outside = join(f.base, 'external-vault');
  mkdirSync(outside);
  const result = await f.tool('literature_setup').execute({ vault: outside }, f.exec());
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'FS_SANDBOX_DENIED');
  assert.equal(f.requests.length, 0);
  assert.equal(f.calls.length, 0);
});

test('setup validates paths itself and never forwards a guess', async (t) => {
  const f = fixture(t);
  const link = join(f.base, 'link-vault');
  symlinkSync(f.vault, link);
  for (const [args, code] of [
    [{ vault: 'relative/path' }, 'INVALID_ARGUMENT'],
    [{ vault: '   ' }, 'INVALID_ARGUMENT'],
    [{ vault: '/' }, 'INVALID_ARGUMENT'],
    [{ vault: join(f.base, 'missing-vault') }, 'VAULT_NOT_FOUND'],
    [{ vault: link }, 'VAULT_UNSAFE'],
    [{ vault: f.vault, standalone: true }, 'INVALID_ARGUMENT'],
  ]) {
    const result = await f.tool('literature_setup').execute(args, f.exec());
    assert.equal(result.ok, false, `${JSON.stringify(args)} must fail`);
    assert.equal(result.error.code, code);
  }
  assert.equal(f.requests.length, 0);
  assert.equal(f.calls.length, 0);
});

test('setup standalone removes a stored vault after approval', async (t) => {
  const f = fixture(t);
  mkdirSync(f.library, { recursive: true });
  writeFileSync(join(f.library, 'settings.json'), JSON.stringify({ version: 1, vault: f.vault }));
  const result = await f.tool('literature_setup').execute({ standalone: true }, f.exec());
  assert.equal(result.ok, true);
  assert.deepEqual(f.calls.map((call) => call.action), ['save-settings', 'init']);
  assert.deepEqual(f.calls[0].args, { vault: null });
  assert.equal(f.requests.length, 1);
  assert.match(f.requests[0].reason, /standalone/);
  assert.equal(result.data.configured_vault, null);
});

test('setup with the already configured vault needs no new approval', async (t) => {
  const f = fixture(t);
  mkdirSync(f.library, { recursive: true });
  writeFileSync(join(f.library, 'settings.json'), JSON.stringify({ version: 1, vault: f.vault }));
  const result = await f.tool('literature_setup').execute({ vault: f.vault }, f.exec());
  assert.equal(result.ok, true);
  assert.deepEqual(f.calls.map((call) => call.action), ['init']);
  assert.equal(f.requests.length, 0);
  assert.equal(result.data.approval, 'unchanged');
});

test('settings file parsing is strict and fails closed', async (t) => {
  const f = fixture(t);
  assert.deepEqual(await readSettings(f.library), {});
  const path = join(f.library, 'settings.json');
  for (const payload of ['nope', '[]', JSON.stringify({ version: 2, vault: null }),
    JSON.stringify({ version: 1, vault: 'relative' }),
    JSON.stringify({ version: 1, vault: null, root: '/tmp' })]) {
    writeFileSync(path, payload);
    await assert.rejects(readSettings(f.library), { code: 'SETTINGS_INVALID' });
  }
  writeFileSync(path, JSON.stringify({ version: 1, vault: f.vault }));
  assert.deepEqual(await readSettings(f.library), { version: 1, vault: f.vault });
  rmSync(path);
  symlinkSync(join(f.base, 'foreign.json'), path);
  await assert.rejects(readSettings(f.library), { code: 'SETTINGS_INVALID' });
});

test('overlay configuration wins over the stored settings file', async (t) => {
  const f = fixture(t);
  writeFileSync(join(f.library, 'settings.json'), JSON.stringify({ version: 1, vault: f.vault }));
  const base = { root: f.library, vault: null, python: 'python3', timeoutMs: 60000, projectRoots: {} };
  const fromFile = await effectiveConfig(base);
  assert.equal(fromFile.vault, f.vault);
  const fromOverlay = await effectiveConfig({ ...base, vault: join(f.workspace, 'Overlay') });
  assert.equal(fromOverlay.vault, join(f.workspace, 'Overlay'));
});

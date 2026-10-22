import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, realpathSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createPreset } from '../preset.js';
import { createToolDefinitions } from '../index.js';

// Actual preset mount config + operation kernel + Python CLI. Session policy is
// a boundary fixture, not a claim of live GUI or browser-user confirmation.
function fixture(t) {
  const parent = '/mnt/c/Documents/tmp'; assert.equal(realpathSync(parent), parent);
  const base = mkdtempSync(join(parent, 'literature-preset-root-'));
  t.after(() => {
    assert.equal(realpathSync(base), base); assert.equal(dirname(base), parent); assert.match(base.slice(parent.length + 1), /^literature-preset-root-/);
    rmSync(base, { recursive: true });
  });
  const ctx = { get: key => key === 'sandboxPolicy' ? { resolve: () => ({ mode: 'workspace-write', workspaceRoot: base }) } : undefined };
  const execution = { agent: { id: 'preset-fixture', session: { header: { cwd: base } } }, callId: 'preset-test', signal: new AbortController().signal };
  const mounted = config => createPreset(config).plugins.find(plugin => plugin.id === 'literature-tools').config;
  const setup = config => createToolDefinitions(ctx, mounted(config)).find(tool => tool.name === 'literature_setup');
  return { base, execution, mounted, setup };
}
test('default preset does not turn normalized default root into an administrator lock', async t => {
  const f = fixture(t); const root = join(f.base, 'chosen-library');
  assert.equal(Object.hasOwn(f.mounted({}), 'root'), false);
  const result = await f.setup({}).execute({ library_root: root }, f.execution);
  assert.equal(result.ok, true, JSON.stringify(result)); assert.equal(result.data.root, root); assert.equal(result.data.initialized, true);
});
test('explicit administrator root remains locked through preset mounting', async t => {
  const f = fixture(t); const fixed = join(f.base, 'fixed'); const other = join(f.base, 'other');
  assert.equal(f.mounted({ root: fixed }).root, fixed);
  const result = await f.setup({ root: fixed }).execute({ library_root: other }, f.execution);
  assert.equal(result.error.code, 'LIBRARY_CONFIG_LOCKED'); assert.equal(existsSync(fixed), false); assert.equal(existsSync(other), false);
});
test('preset root selection preserves an administrator-fixed vault', async t => {
  const f = fixture(t); const vault = join(f.base, 'fixed-vault'); mkdirSync(vault);
  const root = join(f.base, 'selected-state');
  const result = await f.setup({ vault }).execute({ library_root: root }, f.execution);
  assert.equal(result.ok, true, JSON.stringify(result)); assert.equal(result.data.root, root); assert.equal(result.data.vault, vault);
  assert.equal(existsSync(join(root, 'vault')), false); assert.equal(existsSync(join(vault, 'Literature')), true);
});

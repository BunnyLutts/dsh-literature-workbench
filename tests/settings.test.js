import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createService, createToolDefinitions, parseFrontmatter } from '../core.js';

async function environment() {
  const base = await mkdtemp(join(tmpdir(), 'lw-settings-'));
  const vault = join(base, 'Vault');
  await mkdir(vault);
  const configPath = join(base, 'settings.json');
  return { base, vault, configPath, service: createService({ configPath }) };
}

test('default reading policy is enabled without writing or configuring a vault', async () => {
  const { configPath, service } = await environment();
  const status = await service.status();
  assert.equal(status.configured, false);
  assert.deepEqual(status.preferences, { auto_download_read: true });
  assert.equal(status.reading_policy.enabled, true);
  assert.equal(status.reading_policy.scope, 'conversation-intake');
  assert.equal(status.reading_policy.main_text_only, true);
  assert.match(status.reading_policy.instruction, /不能只保存元数据/);
  await assert.rejects(stat(configPath), { code: 'ENOENT' });
});

test('preferences can be saved before a vault exists and survive a fresh service', async () => {
  const { configPath, service } = await environment();
  const saved = await service.run('setup', { auto_download_read: false });
  assert.deepEqual(saved.preferences, { auto_download_read: false });
  assert.equal((await createService({ configPath }).status()).reading_policy.enabled, false);
  assert.equal((await stat(configPath)).mode & 0o777, 0o600);
  assert.equal(JSON.parse(await readFile(configPath, 'utf8')).vault, undefined);
});

test('legacy settings default on; preference saves preserve vault and unrelated fields', async () => {
  const { configPath, vault, service } = await environment();
  await writeFile(configPath, JSON.stringify({ version: 1, vault, future_option: 'retained' }));
  assert.equal((await service.status()).preferences.auto_download_read, true);
  await service.setup({ auto_download_read: false });
  const stored = JSON.parse(await readFile(configPath, 'utf8'));
  assert.equal(stored.vault, vault);
  assert.equal(stored.future_option, 'retained');
  assert.equal(stored.auto_download_read, false);
  await assert.rejects(stat(join(vault, 'Literature')), { code: 'ENOENT' });
});

test('switching or initializing vaults preserves preferences and unrelated settings', async () => {
  const { base, configPath, vault, service } = await environment();
  await service.setup({ auto_download_read: false });
  await service.setup({ vault });
  await service.setup({});
  const second = join(base, 'OtherVault');
  await mkdir(second);
  await service.setup({ vault: second });
  const status = await service.status();
  assert.equal(status.vault, second);
  assert.equal(status.preferences.auto_download_read, false);
  assert.equal(JSON.parse(await readFile(configPath, 'utf8')).auto_download_read, false);
});

test('parallel settings patches across service instances do not lose fields', async () => {
  const { base, vault, configPath, service } = await environment();
  await service.setup({ vault });
  const other = join(base, 'OtherVault');
  await mkdir(other);
  await Promise.all([
    service.setup({ auto_download_read: false }),
    createService({ configPath }).setup({ vault: other }),
  ]);
  const stored = JSON.parse(await readFile(configPath, 'utf8'));
  assert.equal(stored.vault, other);
  assert.equal(stored.auto_download_read, false);
});

test('fixed plugin vault still uses local reading preferences without changing stored vault', async () => {
  const { base, vault, configPath } = await environment();
  const fixed = join(base, 'FixedVault');
  await mkdir(fixed);
  await writeFile(configPath, JSON.stringify({ vault, auto_download_read: true }));
  const service = createService({ configPath, vault: fixed });
  await service.setup({ auto_download_read: false });
  const status = await service.status();
  assert.equal(status.vault, fixed);
  assert.equal(status.preferences.auto_download_read, false);
  assert.equal(JSON.parse(await readFile(configPath, 'utf8')).vault, vault);
  await assert.rejects(service.setup({ vault }), { code: 'INVALID_ARGUMENT' });
});

test('invalid preferences and corrupted settings fail without overwriting existing configuration', async () => {
  const { configPath, vault, service } = await environment();
  await service.setup({ vault });
  const before = await readFile(configPath, 'utf8');
  for (const value of [null, undefined, 'false', 0, [], {}]) {
    await assert.rejects(service.setup({ auto_download_read: value }), { code: 'INVALID_ARGUMENT' });
  }
  await assert.rejects(service.setup({ auto_read: true }), { code: 'INVALID_ARGUMENT' });
  assert.equal(await readFile(configPath, 'utf8'), before);
  const corrupt = JSON.stringify({ vault, auto_download_read: 'false' });
  await writeFile(configPath, corrupt);
  await assert.rejects(service.status(), { code: 'SETTINGS_INVALID' });
  await assert.rejects(service.setup({ auto_download_read: true }), { code: 'SETTINGS_INVALID' });
  assert.equal(await readFile(configPath, 'utf8'), corrupt);
});

test('unavailable vault still reports preferences and permits preference-only saves', async () => {
  const { base, configPath, service } = await environment();
  await writeFile(configPath, JSON.stringify({ vault: join(base, 'missing') }));
  assert.equal((await service.status()).available, false);
  await service.setup({ auto_download_read: false });
  const status = await service.status();
  assert.equal(status.available, false);
  assert.equal(status.preferences.auto_download_read, false);
});

test('saved-paper follow-up follows current policy without pretending to execute downloads', async () => {
  const { base, vault, service } = await environment();
  await service.setup({ vault });
  const first = await service.savePaper({ title: 'Policy paper' });
  assert.equal(first.reading_policy.enabled, true);
  assert.equal(first.follow_up.action, 'acquire-and-read');
  assert.equal(first.follow_up.execution, 'assistant-next-step');
  assert.equal(first.follow_up.source_level, 'metadata');
  const saved = parseFrontmatter(await readFile(join(vault, first.path), 'utf8'));
  assert.equal(saved.fields.source_level, 'metadata');
  const pdf = join(base, 'paper.pdf');
  await writeFile(pdf, '%PDF-1.4 test');
  const attached = await service.savePaper({ title: 'Policy paper', pdf_path: pdf });
  assert.equal(attached.follow_up.action, 'read-existing-full-text');
  assert.match(attached.follow_up.pdf, /\.pdf$/);
  await service.setup({ auto_download_read: false });
  const disabled = await service.savePaper({ title: 'Policy paper' });
  assert.equal(disabled.reading_policy.enabled, false);
  assert.equal(disabled.follow_up.action, 'none');
  await service.setup({ auto_download_read: true });
  const complete = await service.savePaper({ title: 'Policy paper', source_level: 'full_text' });
  assert.equal(complete.follow_up.action, 'none');
  const metadataUpdate = await service.savePaper({ title: 'Policy paper', venue: 'Updated venue' });
  assert.equal(metadataUpdate.follow_up.action, 'none');
});

test('native setup accepts a boolean and remains blocked in read-only sessions', async () => {
  const { configPath, service } = await environment();
  const ctx = { get: () => ({ resolve: async () => ({ mode: 'read-only' }) }) };
  const setup = createToolDefinitions(ctx, { service }).find((tool) => tool.name === 'literature_setup');
  assert.equal(setup.parameters.properties.auto_download_read.type, 'boolean');
  const denied = await setup.execute({ auto_download_read: false }, { agent: { session: {} } });
  assert.equal(denied.error.code, 'READ_ONLY_SESSION');
  await assert.rejects(stat(configPath), { code: 'ENOENT' });
  const invalid = await setup.execute({ auto_download_read: 'false' }, {});
  assert.equal(invalid.error.code, 'INVALID_ARGUMENT');
  const writable = createToolDefinitions({}, { service }).find((tool) => tool.name === 'literature_setup');
  assert.equal((await writable.execute({ auto_download_read: false }, {})).ok, true);
});

// Render the actual client component with a tiny React/transport seam, not a copy
// of its UI logic. No browser credentials or live library mutations are needed.
const registrations = [];
globalThis.window = { __ModuleLoader__: { load: (registration) => registrations.push(registration) } };
await import('../client.js');

function panel(server) {
  const state = [];
  let cursor = 0;
  let Workbench;
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity) }),
    useState(initial) {
      const index = cursor++;
      if (!Object.hasOwn(state, index)) state[index] = initial;
      return [state[index], (value) => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!Object.hasOwn(state, index)) state[index] = { current: initial };
      return state[index];
    },
    useEffect() {},
  };
  const plugin = registrations[0].factory(() => React);
  plugin.apply({
    connection: { rpc: { call: async (_channel, _endpoint, payload) => server(payload) } },
    slots: {
      inject(_name, callback) { callback(); },
      register(options, component) { if (options.name === 'main') Workbench = component; return () => {}; },
    },
  });
  return () => { cursor = 0; return Workbench(); };
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  return [tree, ...(tree.children ?? []).flatMap(nodes)];
}
const button = (tree, label) => nodes(tree).find((node) => node.type === 'button' && node.children.includes(label));
const checkbox = (tree) => nodes(tree).find((node) => node.type === 'input' && node.props.type === 'checkbox');

async function openSettings(render) {
  await button(render(), '刷新').props.onClick();
  button(render(), '设置').props.onClick();
  return render();
}

test('settings UI loads, toggles, saves only preferences and reloads saved state', async () => {
  let saved = true;
  const calls = [];
  const server = async ({ op, args }) => {
    calls.push({ op, args });
    if (op === 'status') return { ok: true, value: { configured: true, available: true, topics: [], preferences: { auto_download_read: saved } } };
    if (op === 'list') return { ok: true, value: {} };
    assert.equal(op, 'setup');
    assert.deepEqual(Object.keys(args), ['auto_download_read']);
    saved = args.auto_download_read;
    return { ok: true, value: { preferences: { auto_download_read: saved } } };
  };
  const render = panel(server);
  let tree = await openSettings(render);
  assert.equal(checkbox(tree).props.checked, true);
  assert.equal(button(tree, '保存阅读偏好').props.disabled, true);
  checkbox(tree).props.onChange({ target: { checked: false } });
  tree = render();
  assert.equal(button(tree, '保存阅读偏好').props.disabled, false);
  await button(tree, '保存阅读偏好').props.onClick();
  assert.equal(saved, false);
  assert.equal(checkbox(render()).props.checked, false);
  assert.equal(button(render(), '保存阅读偏好').props.disabled, true);
  assert(calls.some((call) => call.op === 'setup' && call.args.auto_download_read === false));
  const reloaded = await openSettings(panel(server));
  assert.equal(checkbox(reloaded).props.checked, false);
});

test('settings UI exposes save errors without falsely updating the saved value', async () => {
  const render = panel(async ({ op }) => {
    if (op === 'status') return { ok: true, value: { configured: true, available: true, topics: [], preferences: { auto_download_read: true } } };
    if (op === 'list') return { ok: true, value: {} };
    return { ok: false, error: { code: 'SETTINGS_INVALID', message: 'test save failed' } };
  });
  const tree = await openSettings(render);
  checkbox(tree).props.onChange({ target: { checked: false } });
  await button(render(), '保存阅读偏好').props.onClick();
  assert(nodes(render()).some((node) => node.props.role === 'alert'));
  assert.equal(button(render(), '保存阅读偏好').props.disabled, false);
  assert(nodes(render()).some((node) => node.children.includes('已保存：开启')));
});

test('template settings generate a missing default without overwriting an existing template', async () => {
  let exists = false;
  const calls = [];
  const render = panel(async ({ op, args }) => {
    calls.push({ op, args });
    if (op === 'status') return { ok: true, value: { configured: true, available: true, topics: [], paper_template: { absolute_path: '/temporary-vault/Literature/paper-template.md', exists } } };
    if (op === 'list') return { ok: true, value: {} };
    assert.equal(op, 'setup'); assert.deepEqual(args, {});
    exists = true;
    return { ok: true, value: { paper_template: { exists: true } } };
  });
  let tree = await openSettings(render);
  assert.equal(button(tree, '生成默认模板（不覆盖）').props.disabled, false);
  assert.equal(calls.filter((call) => call.op === 'setup').length, 0);
  await button(tree, '生成默认模板（不覆盖）').props.onClick();
  tree = render();
  assert.equal(button(tree, '生成默认模板（不覆盖）').props.disabled, true);
  assert.equal(calls.filter((call) => call.op === 'setup').length, 1);
});

test('new client does not claim a successful preference save against an old host', async () => {
  const render = panel(async ({ op }) => {
    if (op === 'status') return { ok: true, value: { configured: true, available: true, topics: [] } };
    if (op === 'list') return { ok: true, value: {} };
    return { ok: true, value: { created: [] } };
  });
  const tree = await openSettings(render);
  checkbox(tree).props.onChange({ target: { checked: false } });
  await button(render(), '保存阅读偏好').props.onClick();
  assert(nodes(render()).some((node) => node.props.role === 'alert'));
  assert(nodes(render()).some((node) => node.children.includes('PLUGIN_RELOAD_REQUIRED')));
  assert.equal(button(render(), '保存阅读偏好').props.disabled, false);
});

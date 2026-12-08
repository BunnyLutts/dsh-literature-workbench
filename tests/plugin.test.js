import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createService } from '../core.js';
import { apply, parseSkillFile, createCommand } from '../ui.js';

const TOOL_NAMES = [
  'literature_status', 'literature_setup', 'literature_list', 'literature_read', 'literature_read_pages',
  'literature_save_paper', 'literature_save_note', 'literature_export_bibtex',
];

function fakeCtx({ mode = 'danger-full-access' } = {}) {
  const state = { tools: [], commands: [], skills: [], routes: [], effects: [] };
  const browserPeer = { id: 'browser', principal: { kind: 'owner' }, interactions: 'answer' };
  const scope = {
    skills: {
      register(skill) { state.skills.push(skill); return () => { state.skills = state.skills.filter((entry) => entry !== skill); }; },
    },
    effect(fn, _label) { const disposer = fn(); state.effects.push(disposer); return disposer; },
    connection: {
      browserPeer,
      admit(request) { return { peer: request.peer ?? browserPeer }; },
      fetch: { register(route) { state.routes.push(route); return async () => {}; } },
    },
    logger: { warn() {} },
  };
  const ctx = {
    tools: { register(definition) { state.tools.push(definition); return () => {}; } },
    commands: { register(command) { state.commands.push(command); return () => {}; } },
    get(key) { return key === 'sandboxPolicy' ? { resolve: async () => ({ mode }) } : undefined; },
    inject(names, callback) { assert.ok(Array.isArray(names)); callback(scope); },
    logger: scope.logger,
  };
  return { ctx, state, scope, browserPeer };
}

async function plugin(options = {}) {
  const base = await mkdtemp(join(tmpdir(), 'lw-plugin-'));
  const vault = join(base, 'Vault');
  await mkdir(join(vault, '.obsidian'), { recursive: true });
  const built = fakeCtx(options);
  apply(built.ctx, { configPath: join(base, 'settings.json') });
  const service = createService({ configPath: join(base, 'settings.json') });
  return { ...built, base, vault, service };
}

const execution = (session = {}) => ({
  agent: { id: 'agent-1', session: { header: { cwd: '/tmp' }, id: 'session-1' } },
  callId: 'call-1',
  signal: new AbortController().signal,
});

test('apply registers the eight tools, the command, the skill and one RPC route', async () => {
  const { state } = await plugin();
  assert.deepEqual(state.tools.map((tool) => tool.name), TOOL_NAMES);
  for (const tool of state.tools) {
    assert.equal(tool.parameters.type, 'object');
    assert.equal(typeof tool.execute, 'function');
    assert.equal(typeof tool.output?.render, 'function');
  }
  assert.equal(state.commands.length, 1);
  assert.equal(state.commands[0].name, 'literature');
  assert.equal(state.skills.length, 1);
  assert.equal(state.skills[0].name, 'literature-workbench');
  assert.match(state.skills[0].content, /nature-academic-search/);
  assert.match(state.skills[0].content, /nature-downloader/);
  // The skill loader validates every loaded definition; a missing source is a
  // runtime load failure even when discovery lists the skill.
  for (const field of ['name', 'description', 'source', 'provider', 'content']) {
    assert.equal(typeof state.skills[0][field], 'string', `skill.${field} must be a string`);
  }
  assert.equal(state.skills[0].source, 'bundled');
  assert.equal(state.skills[0].provider, 'literature-workbench');
  assert.equal(state.routes.length, 1);
  assert.equal(state.routes[0].path, '/api/literature-workbench.rpc');
  assert.deepEqual(state.routes[0].methods, ['POST']);
  assert.equal(state.routes[0].requestBody, 'buffered');
});

test('tool envelopes: required fields, unknown fields and successful writes', async () => {
  const { state } = await plugin();
  const [status, setup, savePaper, saveNote, exportBibtex] = ['literature_status', 'literature_setup', 'literature_save_paper', 'literature_save_note', 'literature_export_bibtex'].map((name) => state.tools.find((tool) => tool.name === name));

  const before = await status.execute({}, execution());
  assert.equal(before.ok, true);
  assert.equal(before.data.configured, false);

  const invalidUnknown = await status.execute({ bogus: 1 }, execution());
  assert.equal(invalidUnknown.ok, false);
  assert.equal(invalidUnknown.error.code, 'INVALID_ARGUMENT');
  const missingTitle = await savePaper.execute({}, execution());
  assert.equal(missingTitle.error.code, 'INVALID_ARGUMENT');
  const badEnum = await savePaper.execute({ title: 'x', source_level: 'nope' }, execution());
  assert.equal(badEnum.error.code, 'INVALID_ARGUMENT');

  const { vault } = await mkdtempVault();
  const set = await setup.execute({ vault }, execution());
  assert.equal(set.ok, true);
  const saved = await savePaper.execute({
    title: 'A paper', authors: ['Ada Lovelace'], year: 1843,
    abstract: 'Analytical engines compute.', topics: ['history'],
    claims: [{ claim: 'computes', evidence: 'Analytical engines compute.' }],
  }, execution());
  assert.equal(saved.ok, true);
  assert.equal(saved.data.citekey, 'Lovelace1843Paper');
  const note = await saveNote.execute({ title: 'Memo', body: 'Body', topics: ['history'] }, execution());
  assert.equal(note.ok, true);
  const exported = await exportBibtex.execute({ topic: 'history' }, execution());
  assert.equal(exported.ok, true);
  assert.equal(exported.data.entry_count, 1);
});

async function mkdtempVault() {
  const base = await mkdtemp(join(tmpdir(), 'lw-plugin-vault-'));
  const vault = join(base, 'Vault');
  await mkdir(join(vault, '.obsidian'), { recursive: true });
  return { base, vault };
}

test('read-only sessions cannot write but can read', async () => {
  const { state, service } = await plugin({ mode: 'read-only' });
  const { vault } = await mkdtempVault();
  // Configure through the service so the read-only tool path is the only gate.
  await service.setup({ vault });
  const savePaper = state.tools.find((tool) => tool.name === 'literature_save_paper');
  const status = state.tools.find((tool) => tool.name === 'literature_status');
  const denied = await savePaper.execute({ title: 'x' }, execution());
  assert.equal(denied.ok, false);
  assert.equal(denied.error.code, 'READ_ONLY_SESSION');
  const read = await status.execute({}, execution());
  assert.equal(read.ok, true);
});

test('RPC route serves the browser peer and rejects other peers or envelopes', async () => {
  const { state, browserPeer } = await plugin();
  const { vault } = await mkdtempVault();
  await state.tools.find((tool) => tool.name === 'literature_setup').execute({ vault }, execution());
  const route = state.routes[0];
  const request = (payload, peer = browserPeer) => ({
    peer,
    json: async () => ({ type: 'client-request', rpcId: 'r-1', method: 'literature-workbench.rpc', payload }),
  });

  const ok = await route.fetch(request({ op: 'status' }));
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.type, 'server-response');
  assert.equal(body.rpcId, 'r-1');
  assert.equal(body.result.ok, true);
  assert.equal(body.result.value.configured, true);
  assert.equal(body.result.value.paper_count, 0);

  const failure = await route.fetch(request({ op: 'save-paper', args: {} }));
  const failed = await failure.json();
  assert.equal(failed.result.ok, false);
  assert.equal(failed.result.error.code, 'INVALID_ARGUMENT');

  const forbidden = await route.fetch(request({ op: 'status' }, { id: 'api-peer' }));
  assert.equal(forbidden.status, 403);

  const badEnvelope = await route.fetch({ peer: browserPeer, json: async () => ({ type: 'nope' }) });
  const invalid = await badEnvelope.json();
  assert.equal(invalid.result.error.code, 'INVALID_REQUEST');
});

test('the /literature command returns a JSON envelope', async () => {
  const { state } = await plugin();
  const command = state.commands[0];
  const ok = await command.handler({ rawInput: 'status', signal: new AbortController().signal });
  assert.equal(ok.kind, 'success');
  assert.equal(JSON.parse(ok.text).ok, true);
  const bad = await command.handler({ rawInput: 'no-such-operation', signal: new AbortController().signal });
  assert.equal(bad.kind, 'error');
  assert.equal(JSON.parse(bad.text).error.code, 'INVALID_ACTION');
  const broken = await command.handler({ rawInput: 'status {bad json', signal: new AbortController().signal });
  assert.equal(broken.kind, 'error');
});

test('parseSkillFile splits frontmatter from the bundled body', () => {
  const parsed = parseSkillFile('---\nname: demo\ndescription: "Demo skill"\n---\n\n# Body\n');
  assert.equal(parsed.name, 'demo');
  assert.equal(parsed.description, 'Demo skill');
  assert.match(parsed.content, /# Body/);
});

test('createCommand can be used standalone', async () => {
  const base = await mkdtemp(join(tmpdir(), 'lw-command-'));
  const command = createCommand(createService({ configPath: join(base, 'settings.json') }));
  const result = await command.handler({ rawInput: 'status {}', signal: new AbortController().signal });
  assert.equal(JSON.parse(result.text).data.configured, false);
});

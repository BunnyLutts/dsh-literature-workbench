import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, existsSync, rmSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWorkbenchService, createCommand, apply } from '../ui.js';
import { createToolDefinitions } from '../index.js';

const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
function isolated(t) {
  mkdirSync(validation, { recursive: true });
  const base = mkdtempSync(join(validation, 'ui-test-'));
  t.after(() => {
    assert.equal(realpathSync(base), base);
    assert.equal(dirname(base), validation);
    assert.match(base.slice(validation.length + 1), /^ui-test-/);
    rmSync(base, { recursive: true });
  });
  return base;
}
const execution = (cwd) => ({ agent: { session: { header: { cwd } } }, callId: 'ui-test', signal: new AbortController().signal });
const invoke = async (command, rawInput, exec) => {
  const result = await command.handler({ agent: exec.agent, signal: exec.signal, commandId: exec.callId, rawInput, attachments: [] });
  return { result, value: JSON.parse(result.text) };
};

test('global UI plugin registers all tools and command without installing global restrictions', () => {
  const tools = []; const commands = []; const provided = [];
  apply({ provide: (...args) => provided.push(args), tools: { register: tool => tools.push(tool) }, commands: { register: command => commands.push(command) } });
  assert.equal(tools.length, 13);
  assert.equal(commands.length, 1);
  assert.equal(commands[0].name, 'literature');
  assert.equal(commands[0].recordInput, false);
  assert.equal(provided[0][0], 'literatureWorkbench');
  assert.equal(provided[0][1].definitions[0], tools[0]);
});

test('command and native tool call the exact same business operation with the actual agent', async () => {
  const calls = [];
  const service = createWorkbenchService({ get: key => key === 'sandboxPolicy' ? { resolve: () => ({ mode: 'read-only' }) } : undefined }, {}, {
    runCli: async (action, args, options) => { calls.push({ action, args, options }); return { ok: true, data: { papers: [], total: 0, truncated: false } }; },
  });
  const exec = execution(validation);
  const args = { query: 'title', limit: 3 };
  const native = await service.definitions.find(t => t.name === 'literature_list').execute(args, exec);
  const { value, result } = await invoke(createCommand(service), `list ${JSON.stringify(args)}`, exec);
  assert.deepEqual(value, native);
  assert.equal(result.kind, 'success');
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[0].options.readOnly, true);
  assert.equal(calls[0].options.signal, exec.signal);
});

test('command rejects internal actions, malformed JSON and model-supplied authority fields', async () => {
  const service = createWorkbenchService({}, {}, { runCli: async () => assert.fail('must reject before CLI') });
  const command = createCommand(service);
  for (const rawInput of ['init {}', 'inspect-plan {}', 'save-settings {}', 'list {', 'status {"root":"/tmp"}', 'archive {"plan_id":"x","hostApproved":true}', 'read {"paper_id":"p","path":"Literature/x"}']) {
    const { value, result } = await invoke(command, rawInput, execution(validation));
    assert.equal(value.ok, false, rawInput);
    assert.equal(result.kind, 'error');
  }
});

test('real first-use status is nonwriting and explicit setup creates a deeply absent root under workspace-write', async t => {
  const base = isolated(t);
  const root = join(base, 'missing', 'parents', 'library');
  const ctx = { get: key => key === 'sandboxPolicy' ? { resolve: () => ({ mode: 'workspace-write', workspaceRoot: base }) } : undefined };
  const service = createWorkbenchService(ctx, { root });
  const command = createCommand(service);
  const exec = execution(base);
  const status = await invoke(command, 'status {}', exec);
  assert.equal(status.value.ok, true, JSON.stringify(status));
  assert.equal(status.value.data.initialized, false);
  assert.equal(existsSync(root), false);
  const setup = await invoke(command, 'setup {}', exec);
  assert.equal(setup.value.ok, true, JSON.stringify(setup));
  assert.equal(setup.value.data.initialized, true);
  assert.equal(existsSync(join(root, 'state')), true);
  const stored = await invoke(command, 'save-candidate {"title":"FICTIONAL UI fixture, not literature","authors":["Test"],"source_url":"https://example.invalid/ui-test"}', exec);
  assert.equal(stored.value.ok, true, JSON.stringify(stored));
  const list = await invoke(command, 'list {}', exec);
  assert.equal(list.value.data.total, 1);
  assert.equal(list.value.data.papers[0].status, 'inbox');
  const prepared = await invoke(command, `prepare-archive ${JSON.stringify({ paper_id: stored.value.data.paper_id })}`, exec);
  assert.equal(prepared.value.ok, true);
  const denied = await invoke(command, `archive ${JSON.stringify({ plan_id: prepared.value.data.plan_id })}`, exec);
  assert.equal(denied.value.ok, false);
  assert.equal(denied.value.error.code, 'APPROVAL_UNAVAILABLE');
  assert.equal(existsSync(join(root, 'vault', prepared.value.data.target)), false);
});

test('UI command cannot mutate through a read-only session', async t => {
  const base = isolated(t);
  const root = join(base, 'not-created');
  const service = createWorkbenchService({ get: key => key === 'sandboxPolicy' ? { resolve: () => ({ mode: 'read-only' }) } : undefined }, { root });
  const { value } = await invoke(createCommand(service), 'setup {}', execution(base));
  assert.equal(value.error.code, 'FS_SANDBOX_DENIED');
  assert.equal(existsSync(root), false);
});

test('setup rechecks a policy downgrade during approval before any write', async t => {
  const base = isolated(t); const root = join(base, 'library'); const vault = join(base, 'vault');
  mkdirSync(vault); let mode = 'workspace-write'; let writes = 0;
  const ctx = { get: key => ({
    sandboxPolicy: { resolve: () => ({ mode, workspaceRoot: base }) },
    approval: { request: async () => { mode = 'read-only'; return 'allowed-once'; } },
  })[key] };
  const tool = createToolDefinitions(ctx, { root }, { runCli: async () => { writes++; return { ok: true, data: {} }; } }).find(t => t.name === 'literature_setup');
  const value = await tool.execute({ vault }, execution(base));
  assert.equal(value.error.code, 'FS_SANDBOX_DENIED');
  assert.equal(writes, 0);
});

test('host-fixed vault rejects a UI switch explicitly and without requesting approval', async t => {
  const base = isolated(t); const root = join(base, 'library'); const vault = join(base, 'vault'); const other = join(base, 'other');
  mkdirSync(vault); mkdirSync(other); let asked = false;
  const ctx = { get: key => key === 'approval' ? { request: async () => { asked = true; return 'allowed-once'; } } : undefined };
  const tool = createToolDefinitions(ctx, { root, vault }).find(t => t.name === 'literature_setup');
  for (const args of [{ vault: other }, { standalone: true }]) {
    const value = await tool.execute(args, execution(base));
    assert.equal(value.error.code, 'VAULT_CONFIG_LOCKED');
  }
  assert.equal(asked, false);
  assert.equal(existsSync(root), false);
});

test('client declares every directly accessed Cordis service, including remote command transport', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  const declaration = /inject:\s*\[([^\]]+)\]/.exec(source);
  assert.ok(declaration, 'Client must declare its service dependencies.');
  const injected = new Set([...declaration[1].matchAll(/'([^']+)'/g)].map(match => match[1]));
  const accessed = new Set([...source.matchAll(/\bctx\.([A-Za-z_$][\w$]*)\s*\./g)].map(match => match[1]));
  assert.ok(accessed.has('remote'), 'The UI command transport must be covered by this regression.');
  for (const service of accessed) assert.ok(injected.has(service), `ctx.${service} requires inject: ['${service}']`);
  for (const match of source.matchAll(/\bctx\.remote\.([A-Za-z_$][\w$]*)\s*\./g)) {
    assert.ok(injected.has(`remote.${match[1]}`), `Remote namespace ${match[1]} needs its own injection.`);
  }
});

test('client refresh wiring reloads open details and clears prior-library state on setup', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  assert.ok(source.includes("const updated = await call('read', { paper_id: paperId });"));
  assert.ok(source.includes('if (current(token)) setDetail(updated);'));
  assert.match(source, /if \(action === 'setup'\) \{\s*setDetail\(null\); setReadingId\(''\)/);
  assert.ok(source.includes('load(token, { paperId: null, resetFilters: true })'));
  assert.ok(source.includes('active.current === token'));
  assert.ok(source.includes('if (current(token)) setBusy(false)'));
});

test('client project search wiring preserves totals, truncation and selected filter', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  assert.ok(source.includes('projectQuery ? { query: projectQuery } : {}'));
  assert.ok(source.includes('setProjectList(descriptors)'));
  assert.ok(source.includes('projectList?.total'));
  assert.ok(source.includes('projectList?.truncated'));
  assert.ok(source.includes('!projects.some(p => p.project_id === project)'));
  assert.ok(source.includes("['library', 'projects'].includes(tab) && projectSearch()"));
});

test('client form wiring permits unknown authors and supplies metadata summary without a required-field trap', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  assert.equal(source.includes("'authors:list!'"), false);
  assert.ok(source.includes("action === 'save-candidate' && !args.authors) args.authors = []"));
  assert.ok(source.includes("const required = field.includes('!') && !placeholderSummary"));
  assert.ok(source.includes("value: placeholderSummary ? 'Not assessable from metadata only.'"));
});

test('client uses host slots, inert content and only theme-token colors', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
  for (const slot of ['sidebar.panellist', 'main', 'conversation.view']) assert.ok(source.includes(`register('${slot}'`));
  assert.ok(source.includes("id: '@local/dsh-literature-workbench'"));
  assert.ok(source.includes('response.value?.result?.text'));
  assert.equal(/dangerouslySetInnerHTML|document\.body|<iframe|require\(['"]@deepseek-ai/.test(source), false);
  assert.equal(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(/i.test(source), false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { apply, createToolDefinitions } from '../index.js';
import { TOOL_SPECS, OUTPUT_SCHEMA } from '../schemas.js';
import { createPreset } from '../preset.js';

const packageRoot = process.env.DSH_PNPM_ROOT;
const unavailable = !packageRoot && 'Set DSH_PNPM_ROOT to the installed .pnpm directory for actual-host tests.';
let host;
async function modules() {
  if (host) return host;
  const toolsDir = readdirSync(packageRoot).find((entry) => entry.startsWith('@deepseek-ai+dsh-tools@'));
  if (!toolsDir) throw new Error('Installed @deepseek-ai/dsh-tools package not found.');
  const toolsFile = join(packageRoot, toolsDir, 'node_modules/@deepseek-ai/dsh-tools/lib/index.js');
  const require = createRequire(toolsFile);
  const cordis = await import(pathToFileURL(require.resolve('@deepseek-ai/cordis')).href);
  const tools = await import(pathToFileURL(toolsFile).href);
  const scope = await import(pathToFileURL(require.resolve('@deepseek-ai/dsh-scope')).href);
  const approval = await import(pathToFileURL(require.resolve('@deepseek-ai/dsh-user-approval')).href);
  const registryDir = readdirSync(packageRoot).find((entry) => entry.startsWith('@deepseek-ai+dsh-agent-preset-registry@'));
  const presets = await import(pathToFileURL(join(packageRoot, registryDir,
    'node_modules/@deepseek-ai/dsh-agent-preset-registry/lib/index.js')).href);
  const skillDir = readdirSync(packageRoot).find((entry) => entry.startsWith('@deepseek-ai+dsh-skill@'));
  const skillFsDir = readdirSync(packageRoot).find((entry) => entry.startsWith('@deepseek-ai+dsh-skill-filesystem@'));
  const skills = await import(pathToFileURL(join(packageRoot, skillDir,
    'node_modules/@deepseek-ai/dsh-skill/lib/index.js')).href);
  const skillFilesystem = await import(pathToFileURL(join(packageRoot, skillFsDir,
    'node_modules/@deepseek-ai/dsh-skill-filesystem/lib/index.js')).href);
  const policyDir = readdirSync(packageRoot).find((entry) => entry.startsWith('@deepseek-ai+dsh-sandbox-policy@'));
  const policy = await import(pathToFileURL(join(packageRoot, policyDir,
    'node_modules/@deepseek-ai/dsh-sandbox-policy/lib/index.js')).href);
  host = { ...cordis, ...tools, ...scope, ...approval, ...presets, ...skills, ...skillFilesystem, ...policy };
  return host;
}

function promptStub() {
  return {
    tools: () => () => {}, section: () => () => {}, context: () => () => {},
    getSectionOrder: () => 0, getContextOrder: () => 0,
  };
}

function fakeSession() {
  const events = [{ type: 'turn/start', data: {} }];
  return {
    events,
    get seq() { return events.length; },
    eventAt: (seq) => events[seq],
    append: (type, data) => { events.push({ type, data }); },
  };
}

test('installed host accepts every native input and output schema', { skip: unavailable }, async () => {
  const { assertObjectJsonSchema, assertSupportedJsonSchema, entryListProblem } = await modules();
  for (const tool of TOOL_SPECS) assert.doesNotThrow(() => assertObjectJsonSchema(tool.parameters));
  assert.doesNotThrow(() => assertSupportedJsonSchema(OUTPUT_SCHEMA));
  assert.equal(entryListProblem(createPreset().plugins), undefined);
});

test('actual ToolRuntime hides inherited bypass tools and forces native schemas under PTC host default', { skip: unavailable }, async (t) => {
  const { Context, ToolRuntime, createScope } = await modules();
  const ctx = new Context();
  ctx.provide('systemPrompt', promptStub());
  new ToolRuntime(ctx, { mode: 'ptc' });
  const simple = (name) => ({
    name, description: 'Fixture', parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: { schema: { type: 'object' }, render: () => [{ type: 'text', text: '{}' }] },
    execute: async () => ({}),
  });
  ctx.tools.register(simple('bash'));
  ctx.tools.register(simple('write'));
  const agent = { session: fakeSession() };
  const scope = createScope(ctx, agent);
  t.after(() => scope.dispose());
  apply(scope.ctx);
  assert.deepEqual(ctx.tools.schemas(agent).map((item) => item.name), TOOL_SPECS.map((item) => item.name));
  assert.equal(ctx.tools.get('bash', agent), undefined);
  assert.equal(ctx.tools.get('write', agent), undefined);
  assert.equal(ctx.tools.schemas(agent).some((item) => item.name === 'run_code'), false);
  const hidden = await ctx.tools.execute({
    name: 'bash', arguments: {}, callId: 'hidden-call', agent, signal: new AbortController().signal,
  });
  assert.equal(hidden.isError, true);
  // Even a subsequently mounted same-scope tool cannot bypass the monotonic guard.
  scope.ctx.tools.register(simple('unexpected_writer'));
  const guarded = await ctx.tools.execute({
    name: 'unexpected_writer', arguments: {}, callId: 'guarded-call', agent, signal: new AbortController().signal,
  });
  assert.equal(guarded.isError, true);
  assert.match(JSON.stringify(guarded), /explicit literature/);
});

test('actual ApprovalService audits and gates native archive callback through answerer channel', { skip: unavailable }, async () => {
  const { Context, ApprovalService } = await modules();
  const ctx = new Context();
  ctx.provide('systemPrompt', promptStub());
  new ApprovalService(ctx, { policy: 'ask' });
  ctx.provide('sandboxPolicy', { resolve: () => ({ mode: 'danger-full-access', workspaceRoot: process.cwd() }) });
  const agent = { session: fakeSession() };
  const sequence = [];
  ctx.on('approval/request', async (request) => {
    sequence.push('host-human-answerer');
    assert.equal(request.agent, agent);
    assert.equal(request.toolName, 'literature_archive');
    assert.match(request.reason, /source text approved for archival/);
    return 'allowed-once';
  });
  const plan = {
    plan_id: 'plan-actual', preview: 'source text approved for archival',
    target: 'Literature/20-papers/p-actual.md', content_sha256: 'b'.repeat(64),
    expires_at: new Date(Date.now() + 600000).toISOString(),
  };
  const defs = createToolDefinitions(ctx, {}, { runCli: async (action, _args, options) => {
    sequence.push(action);
    if (action === 'archive') assert.equal(options.hostApproved, true);
    return { ok: true, data: action === 'inspect-plan' ? plan : { archived: true } };
  } });
  const value = await defs.find((item) => item.name === 'literature_archive').execute({ plan_id: plan.plan_id }, {
    agent, callId: 'actual-approval-call', signal: new AbortController().signal,
  });
  assert.equal(value.ok, true);
  assert.deepEqual(sequence, ['inspect-plan', 'host-human-answerer', 'inspect-plan', 'archive']);
  assert.deepEqual(agent.session.events.map((event) => event.type), [
    'turn/start', 'approval/asked', 'approval/decided',
  ]);
  assert.equal(agent.session.events[2].data.outcome, 'allowed-once');
});

test('actual approval policy never and absent human answerer both fail closed', { skip: unavailable }, async () => {
  const { Context, ApprovalService } = await modules();
  for (const [policy, expected] of [['never', 'rejected'], ['ask', 'unavailable']]) {
    const ctx = new Context();
    ctx.provide('systemPrompt', promptStub());
    new ApprovalService(ctx, { policy });
    const agent = { session: fakeSession() };
    const result = await ctx.approval.request({ agent, toolName: 'literature_archive', callId: 'no-human', reason: 'test' });
    assert.equal(result, expected);
    assert.equal(agent.session.events.at(-1).data.outcome, expected);
  }
});

test('actual SkillRegistry and filesystem provider resolve allowlisted referenced resources', { skip: unavailable }, async (t) => {
  const { Context, SkillRegistry, FileSystemSkillProvider, createScope } = await modules();
  const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
  mkdirSync(validation, { recursive: true });
  const root = mkdtempSync(join(validation, 'host-skills-'));
  const skillRoot = join(root, 'skills', 'nature-academic-search');
  mkdirSync(join(skillRoot, 'static/core'), { recursive: true });
  writeFileSync(join(skillRoot, 'SKILL.md'), '---\nname: nature-academic-search\ndescription: Isolated host skill provider fixture.\n---\nRead manifest.yaml and static/core/reference.md.\n');
  writeFileSync(join(skillRoot, 'manifest.yaml'), 'fixture: host-provider\n');
  writeFileSync(join(skillRoot, 'static/core/reference.md'), '# Host-owned resource\nA reference resolved from the actual provider.\n');
  const ctx = new Context();
  new SkillRegistry(ctx);
  ctx.provide('workingDirectory', { ensure: async () => root });
  let provider;
  const unregister = ctx.skills.registerProvider((control) => {
    provider = new FileSystemSkillProvider(ctx, control, {
      includeDefaultRoots: false, customSkillDirs: [join(root, 'skills')], watch: false,
    });
    return provider;
  });
  const agent = { session: fakeSession() };
  const scope = createScope(ctx, agent);
  t.after(async () => {
    unregister();
    await provider.dispose();
    scope.dispose();
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), validation);
    assert.match(root.slice(validation.length + 1), /^host-skills-/);
    rmSync(root, { recursive: true });
  });
  const defs = createToolDefinitions(scope.ctx, {}, {
    runCli: async () => { throw new Error('Documentation read must not spawn CLI.'); },
  });
  const result = await defs.find((tool) => tool.name === 'literature_read').execute({
    path: '@skills/nature-academic-search/static/core/reference.md',
  }, { agent, callId: 'host-skill-doc', signal: new AbortController().signal });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.match(result.data.text, /actual provider/);
  assert.equal(JSON.stringify(result.data).includes(root), false);
  assert.equal(result.data.execution_permitted, false);
});

test('actual SandboxPolicyService selects session mode and workspace before literature CLI calls', { skip: unavailable }, async (t) => {
  const { Context, SandboxPolicyService } = await modules();
  const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
  mkdirSync(validation, { recursive: true });
  const root = mkdtempSync(join(validation, 'host-policy-'));
  mkdirSync(join(root, 'other-workspace'));
  t.after(() => {
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), validation);
    assert.match(root.slice(validation.length + 1), /^host-policy-/);
    rmSync(root, { recursive: true });
  });
  const ctx = new Context();
  ctx.provide('systemPrompt', promptStub());
  ctx.provide('sessionProjections', {
    register: () => () => {},
    stateOf: (session, key) => { assert.equal(key, 'sandboxMode'); return session.modeOverride ?? null; },
  });
  new SandboxPolicyService(ctx, { mode: 'read-only', workspaceRoot: root });
  const agent = { session: { ...fakeSession(), header: { cwd: root } } };
  const calls = [];
  const defs = createToolDefinitions(ctx, { root }, { runCli: async (action, _args, options) => {
    calls.push({ action, options });
    return { ok: true, data: {} };
  } });
  const call = (name, args) => defs.find((tool) => tool.name === name).execute(args, {
    agent, callId: 'host-policy-call', signal: new AbortController().signal,
  });
  const candidate = { title: 'Policy fixture', authors: [], source_url: 'https://example.invalid/fixture' };
  assert.equal((await call('literature_save_candidate', candidate)).error.code, 'FS_SANDBOX_DENIED');
  assert.equal(calls.length, 0);
  assert.equal((await call('literature_status', {})).ok, true);
  assert.equal(calls.at(-1).options.readOnly, true);
  agent.session.modeOverride = 'workspace-write';
  assert.equal((await call('literature_save_candidate', candidate)).ok, true);
  assert.equal(calls.at(-1).options.readOnly, false);
  agent.session.header.cwd = join(root, 'other-workspace');
  assert.equal((await call('literature_save_candidate', candidate)).error.code, 'FS_SANDBOX_DENIED');
  assert.equal(calls.length, 2);
});

test('actual bundled workbench skill is discoverable from an unrelated cwd without installation', { skip: unavailable }, async (t) => {
  const { Context, SkillRegistry, FileSystemSkillProvider, createScope } = await modules();
  const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
  mkdirSync(validation, { recursive: true });
  const unrelated = mkdtempSync(join(validation, 'portable-skill-'));
  const config = createPreset().plugins.find((entry) => entry.id === 'literature-skill-filesystem').config;
  assert.equal(realpathSync(config.bundledSkillDir), realpathSync(fileURLToPath(new URL('../../.agents/skills/literature-workbench/', import.meta.url))));
  const ctx = new Context();
  new SkillRegistry(ctx);
  ctx.provide('workingDirectory', { ensure: async () => unrelated });
  let provider;
  const unregister = ctx.skills.registerProvider((control) => {
    provider = new FileSystemSkillProvider(ctx, control, {
      ...config, includeDefaultRoots: false, watch: false,
    });
    return provider;
  });
  const agent = { session: { ...fakeSession(), header: { cwd: unrelated } } };
  const scope = createScope(ctx, agent);
  t.after(async () => {
    unregister();
    await provider.dispose();
    scope.dispose();
    assert.equal(realpathSync(unrelated), unrelated);
    assert.equal(dirname(unrelated), validation);
    assert.match(unrelated.slice(validation.length + 1), /^portable-skill-/);
    rmSync(unrelated, { recursive: true });
  });
  const summaries = await ctx.skills.list({ cwd: unrelated, scope: agent, signal: new AbortController().signal });
  const summary = summaries.find((entry) => entry.name === 'literature-workbench');
  assert.ok(summary, 'Explicit code-relative bundle must discover the real sole workbench Skill.');
  assert.equal(summary.source, 'bundled');
  assert.equal(realpathSync(summary.resourceBase.path), realpathSync(config.bundledSkillDir));
  const defs = createToolDefinitions(scope.ctx, {}, { runCli: async () => { throw new Error('No CLI for skill resource reads.'); } });
  const result = await defs.find((entry) => entry.name === 'literature_read').execute({
    path: '@skills/literature-workbench/SKILL.md',
  }, { agent, callId: 'portable-skill-call', signal: new AbortController().signal });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.match(result.data.text, /literature-workbench/);
  assert.equal(result.data.path, '@skills/literature-workbench/SKILL.md');
  assert.equal(result.data.execution_permitted, false);
});

test('actual direct bundled skill root excludes a future private sibling skill', { skip: unavailable }, async (t) => {
  const { Context, SkillRegistry, FileSystemSkillProvider } = await modules();
  const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
  mkdirSync(validation, { recursive: true });
  const root = mkdtempSync(join(validation, 'scoped-bundle-'));
  const selected = join(root, 'skills/literature-workbench');
  const sibling = join(root, 'skills/private-sibling');
  for (const path of [selected, sibling, join(root, 'unrelated')]) mkdirSync(path, { recursive: true });
  for (const [directory, name] of [[selected, 'literature-workbench'], [sibling, 'private-sibling']]) {
    writeFileSync(join(directory, 'SKILL.md'), `---\nname: ${name}\ndescription: Explicit isolated fixture\n---\nTest-only skill.\n`);
  }
  const ctx = new Context();
  new SkillRegistry(ctx);
  let provider;
  const unregister = ctx.skills.registerProvider((control) => {
    provider = new FileSystemSkillProvider(ctx, control, {
      bundledSkillDir: selected, includeDefaultRoots: false, watch: false,
    });
    return provider;
  });
  t.after(async () => {
    unregister();
    await provider.dispose();
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), validation);
    assert.match(root.slice(validation.length + 1), /^scoped-bundle-/);
    rmSync(root, { recursive: true });
  });
  const summaries = await ctx.skills.list({ cwd: join(root, 'unrelated') });
  assert.deepEqual(summaries.map((entry) => entry.name), ['literature-workbench']);
  assert.equal(summaries[0].resourceBase.path, selected);
});

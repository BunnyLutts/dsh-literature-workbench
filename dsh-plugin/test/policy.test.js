import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createToolDefinitions, executeCli, resolveConfig } from '../index.js';
import { resolveCliPolicy } from '../policy.js';

const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
const exec = () => ({ agent: { session: { header: {} } }, callId: 'policy-test', signal: new AbortController().signal });
const writes = [
  ['literature_save_candidate', { title: 'Fixture', authors: [], source_url: 'https://example.invalid/policy' }],
  ['literature_save_reading', { paper_id: 'p-fixture', source_level: 'abstract_only', summary: 'Fixture' }],
  ['literature_save_digest', { title: 'Fixture', body: 'Fixture' }],
  ['literature_save_project', { project_id: 'alpha', name: 'Alpha', research_question: 'Fixture question?' }],
  ['literature_link_project', { project_id: 'alpha', paper_id: 'p-fixture', relevance_reason: 'Fixture reason.' }],
  ['literature_prepare_archive', { paper_id: 'p-fixture' }],
  ['literature_archive', { plan_id: 'plan-policy' }],
];
const reads = [
  ['literature_status', {}], ['literature_list', {}], ['literature_list_projects', {}],
  ['literature_read', { paper_id: 'p-fixture' }], ['literature_read', { project_id: 'alpha' }],
];

function fixture(t) {
  mkdirSync(validation, { recursive: true });
  const root = mkdtempSync(join(validation, 'policy-test-'));
  const workspace = join(root, 'workspace');
  const library = join(workspace, 'library');
  const elsewhere = join(root, 'workspace-sibling');
  mkdirSync(library, { recursive: true });
  mkdirSync(elsewhere);
  t.after(() => {
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), validation);
    assert.match(root.slice(validation.length + 1), /^policy-test-/);
    rmSync(root, { recursive: true });
  });
  let policy = { mode: 'workspace-write', workspaceRoot: workspace };
  const calls = [];
  const sessions = [];
  const questions = [];
  const prepared = {
    plan_id: 'plan-policy', expires_at: new Date(Date.now() + 600000).toISOString(),
    target: 'Literature/20-papers/p-fixture.md', preview: 'Approved fixture text.',
    content_sha256: 'c'.repeat(64),
  };
  const services = {
    sandboxPolicy: { resolve: ({ session }) => { sessions.push(session); return typeof policy === 'function' ? policy() : policy; } },
    approval: { request: async (request) => { questions.push(request); return 'allowed-once'; } },
  };
  const ctx = { get: (key) => services[key] };
  const defs = createToolDefinitions(ctx, { root: library }, {
    runCli: async (action, args, options) => {
      calls.push({ action, args, options });
      return { ok: true, data: action === 'inspect-plan' ? prepared : { action } };
    },
  });
  return {
    root, workspace, library, elsewhere, services, sessions, calls, questions,
    setPolicy: (value) => { policy = value; },
    call: (name, args, context = exec()) => defs.find((d) => d.name === name).execute(args, context),
  };
}

test('known read-only session denies every mutation before CLI or human prompt', async (t) => {
  const f = fixture(t);
  f.setPolicy({ mode: 'read-only', workspaceRoot: f.workspace });
  for (const [name, args] of writes) {
    const result = await f.call(name, args);
    assert.equal(result.ok, false, name);
    assert.equal(result.error.code, 'FS_SANDBOX_DENIED', name);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(f.questions.length, 0);
});

test('safe reads use no-write CLI mode when policy is read-only, missing, unknown, or throws', async (t) => {
  const f = fixture(t);
  for (const policy of [
    { mode: 'read-only', workspaceRoot: f.workspace },
    { mode: 'unrecognized', workspaceRoot: f.workspace },
    () => { throw new Error('unavailable'); },
  ]) {
    f.setPolicy(policy);
    for (const [name, args] of reads) {
      const result = await f.call(name, args);
      assert.equal(result.ok, true, name);
      assert.equal(f.calls.at(-1).options.readOnly, true, name);
    }
  }
  delete f.services.sandboxPolicy;
  for (const [name, args] of reads) {
    assert.equal((await f.call(name, args)).ok, true, name);
    assert.equal(f.calls.at(-1).options.readOnly, true, name);
  }
});

test('missing or uncertain policy denies writes without substituting approval or deployment assumptions', async (t) => {
  const f = fixture(t);
  for (const policy of [undefined, { mode: 'unknown' }, () => { throw new Error('/private/policy'); }]) {
    f.setPolicy(policy);
    for (const [name, args] of writes) {
      const result = await f.call(name, args);
      assert.equal(result.error.code, 'FILE_POLICY_UNAVAILABLE', name);
      assert.equal(result.error.message.includes('/private/policy'), false);
    }
  }
  delete f.services.sandboxPolicy;
  assert.equal((await f.call(...writes[0])).error.code, 'FILE_POLICY_UNAVAILABLE');
  assert.equal(f.calls.length, 0);
  assert.equal(f.questions.length, 0);
});

test('workspace-write checks canonical containment rather than path prefix, but permits safe outside-root reads', async (t) => {
  const f = fixture(t);
  f.setPolicy({ mode: 'workspace-write', workspaceRoot: f.elsewhere });
  for (const [name, args] of writes) assert.equal((await f.call(name, args)).error.code, 'FS_SANDBOX_DENIED');
  assert.equal(f.calls.length, 0);
  assert.equal(f.questions.length, 0);
  assert.equal((await f.call('literature_status', {})).ok, true);
  assert.equal(f.calls.at(-1).options.readOnly, true);
});

test('in-workspace and explicit full-access policies pass exact session identity and do not request escalation', async (t) => {
  const f = fixture(t);
  const context = exec();
  assert.equal((await f.call(...writes[0], context)).ok, true);
  assert.equal(f.calls.at(-1).options.readOnly, false);
  assert.equal(f.sessions.at(-1), context.agent.session);
  f.setPolicy({ mode: 'danger-full-access', workspaceRoot: f.elsewhere });
  assert.equal((await f.call(...writes[0], context)).ok, true);
  assert.equal(f.calls.at(-1).options.readOnly, false);
  assert.equal(f.questions.length, 0);
});

test('downgrading policy during human archive approval blocks post-wait reinspection and commit', async (t) => {
  const f = fixture(t);
  f.services.approval.request = async (request) => {
    f.questions.push(request);
    f.setPolicy({ mode: 'read-only', workspaceRoot: f.workspace });
    return 'allowed-once';
  };
  const result = await f.call('literature_archive', { plan_id: 'plan-policy' });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'FS_SANDBOX_DENIED');
  assert.deepEqual(f.calls.map(({ action }) => action), ['inspect-plan']);
  assert.equal(f.questions.length, 1);
});

test('internal no-write option refuses mutating action before spawning any executable', async () => {
  const config = resolveConfig({ python: 'must-not-run-a-python-process' });
  for (const action of ['save-candidate', 'save-reading', 'save-digest', 'prepare-archive', 'archive']) {
    await assert.rejects(executeCli(config, action, {}, { readOnly: true, hostApproved: action === 'archive' }), { code: 'READ_ONLY_ACTION' });
  }
});

test('a document vault outside the workspace blocks mutations even when the workbench root is inside', async (t) => {
  const f = fixture(t);
  const policies = { get: () => f.services.sandboxPolicy };
  f.setPolicy({ mode: 'workspace-write', workspaceRoot: f.workspace });
  const outsideVault = join(f.elsewhere, 'ObsidianVault');
  mkdirSync(outsideVault);
  const outside = resolveConfig({ root: f.library, vault: outsideVault });
  await assert.rejects(resolveCliPolicy(policies, outside, 'save-candidate', exec()),
    { code: 'FS_SANDBOX_DENIED' });
  const safe = await resolveCliPolicy(policies, outside, 'status', exec());
  assert.equal(safe.readOnly, true, 'safe reads stay available without write permission');
  const insideVault = join(f.workspace, 'ObsidianVault');
  mkdirSync(insideVault);
  const inside = resolveConfig({ root: f.library, vault: insideVault });
  assert.deepEqual(await resolveCliPolicy(policies, inside, 'save-candidate', exec()), { readOnly: false });
});

import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { scopeAuthorization } from '../authorization.js';
import { WorkbenchError } from '../errors.js';
import { TOOL_SPECS } from '../schemas.js';

// User-approved mounted Windows tmp only. These are fictional fixtures, never a
// formal library, real research, live session, or evidence of real UI approval.
const tmp = '/mnt/c/Documents/tmp';
assert.equal(realpathSync(tmp), tmp);
assert.equal(lstatSync(tmp).isDirectory(), true);
const base = mkdtempSync(join(tmp, 'literature-core-permissions-'));
const oldRoot = process.env.DSH_LITERATURE_ROOT;
process.env.DSH_LITERATURE_ROOT = join(base, 'home-global-default');
const { createToolDefinitions, DEFAULT_ROOT } = await import('../index.js');
if (oldRoot === undefined) delete process.env.DSH_LITERATURE_ROOT;
else process.env.DSH_LITERATURE_ROOT = oldRoot;
after(() => {
  // Check the exact unique target immediately before recursive cleanup.
  assert.equal(realpathSync(base), base);
  assert.equal(dirname(base), tmp);
  assert.match(base.slice(tmp.length + 1), /^literature-core-permissions-[A-Za-z0-9]+$/);
  assert.equal(lstatSync(base).isDirectory(), true);
  rmSync(base, { recursive: true });
  assert.equal(existsSync(base), false);
});

let sequence = 0;
function fixture({ config = {}, seam = false } = {}) {
  const workspace = join(base, `workspace-${++sequence}`);
  mkdirSync(workspace);
  const root = join(workspace, 'library');
  const vault = join(workspace, 'Obsidian');
  mkdirSync(join(vault, '.obsidian'), { recursive: true });
  const policy = { mode: 'workspace-write', workspaceRoot: workspace };
  const session = { header: { cwd: workspace } };
  const execution = { agent: { session }, callId: `fixture-${sequence}`, signal: new AbortController().signal };
  const calls = [], requests = [], policyRequests = [];
  const services = {
    sandboxPolicy: { resolve: request => { policyRequests.push(request); return { ...policy }; } },
    // Deliberate policy-never double; NOT a live approval decision.
    approval: { request: async request => { requests.push(request); return 'rejected'; } },
  };
  const ctx = { get: key => services[key] };
  const defs = createToolDefinitions(ctx, config, seam ? {
    runCli: async (action, args, options) => {
      calls.push({ action, args, options });
      return { ok: true, data: action === 'inspect-plan' ? {
        plan_id: 'fixture-plan', preview: 'FICTIONAL immutable preview.',
        target: 'Literature/20-papers/fixture.md', content_sha256: 'a'.repeat(64),
        expires_at: new Date(Date.now() + 600000).toISOString(),
      } : { action } };
    },
  } : {});
  const call = (action, args = {}, exec = execution) => defs.find(d => d.name === `literature_${action.replaceAll('-', '_')}`).execute(args, exec);
  return { workspace, root, vault, policy, execution, session, services, ctx, call, calls, requests, policyRequests };
}
const candidate = suffix => ({ title: `FICTIONAL permission fixture ${suffix}`, authors: ['Fixture'], source_url: `https://example.invalid/core-permissions/${suffix}` });
const success = result => { assert.equal(result.ok, true, JSON.stringify(result)); return result.data; };
const denied = (result, code) => { assert.equal(result.ok, false, JSON.stringify(result)); assert.equal(result.error.code, code, JSON.stringify(result)); };

test('all thirteen operations expose a location-only optional selector', () => {
  assert.equal(TOOL_SPECS.length, 13);
  for (const spec of TOOL_SPECS) {
    assert.equal(spec.parameters.properties.library_root.type, 'string');
    assert.equal(spec.parameters.required.includes('library_root'), false);
    for (const key of ['session_id', 'mode', 'approved', 'authorizer', 'hostApproved']) {
      assert.equal(Object.hasOwn(spec.parameters.properties, key), false);
    }
  }
});

test('default omission retains shared global fixture and denies workspace writes without creating it', async () => {
  const f = fixture();
  const status = success(await f.call('status'));
  assert.equal(status.root, DEFAULT_ROOT);
  assert.equal(status.access.workspace_root, f.workspace);
  assert.equal(status.access.mode, 'workspace-write');
  assert.equal(status.access.can_write, false);
  assert.equal(status.access.reason_code, 'FS_SANDBOX_DENIED');
  denied(await f.call('setup'), 'FS_SANDBOX_DENIED');
  denied(await f.call('save-candidate', candidate('default')), 'FS_SANDBOX_DENIED');
  assert.equal(existsSync(DEFAULT_ROOT), false);
  assert.deepEqual(readdirSync(f.workspace), ['Obsidian']);
});

test('real CLI selects independent roots per call and reads only selected-root settings', async () => {
  const f = fixture();
  const second = join(f.workspace, 'second-library');
  success(await f.call('setup', { library_root: f.root }));
  success(await f.call('setup', { library_root: second }));
  const a = success(await f.call('save-candidate', { library_root: f.root, ...candidate('a') }));
  const b = success(await f.call('save-candidate', { library_root: second, ...candidate('b') }));
  assert.notEqual(a.paper_id, b.paper_id);
  const firstList = success(await f.call('list', { library_root: f.root }));
  const secondList = success(await f.call('list', { library_root: second }));
  assert.equal(JSON.stringify(firstList).includes('fixture a'), true);
  assert.equal(JSON.stringify(firstList).includes('fixture b'), false);
  assert.equal(JSON.stringify(secondList).includes('fixture b'), true);
  // Direct settings writes are fixture construction only, not application authorization.
  writeFileSync(join(f.root, 'settings.json'), JSON.stringify({ version: 1, vault: f.vault }));
  const first = success(await f.call('status', { library_root: f.root }));
  const other = success(await f.call('status', { library_root: second }));
  assert.equal(first.vault, f.vault);
  assert.equal(other.vault, join(second, 'vault'));
  assert.equal(first.access.can_write, true);
  assert.equal(other.access.can_write, true);
  assert.equal(existsSync(DEFAULT_ROOT), false);
  for (const request of f.policyRequests) {
    assert.deepEqual(Object.keys(request), ['session']);
    assert.equal(request.session, f.session);
  }
});

test('selector validation and Python payload stripping happen before execution', async () => {
  const f = fixture({ seam: true });
  for (const root of ['relative', '/', ' ', '/tmp/control\npath', '/tmp/nul\0path']) {
    denied(await f.call('status', { library_root: root }), 'INVALID_ARGUMENT');
  }
  success(await f.call('save-candidate', { library_root: f.root, ...candidate('stripped') }));
  assert.deepEqual(f.calls[0].args, candidate('stripped'));
  assert.equal(Object.hasOwn(f.calls[0].args, 'library_root'), false);
});

test('read-only, unknown, missing, outside-root and outside-vault policies remain no-write', async () => {
  const f = fixture();
  success(await f.call('setup', { library_root: f.root }));
  for (const [mode, code] of [['read-only', 'FS_SANDBOX_DENIED'], ['unknown', 'FILE_POLICY_UNAVAILABLE']]) {
    f.policy.mode = mode;
    const status = success(await f.call('status', { library_root: f.root }));
    assert.equal(status.access.mode, mode);
    assert.equal(status.access.can_write, false);
    denied(await f.call('save-candidate', { library_root: f.root, ...candidate(mode) }), code);
  }
  f.policy.mode = 'workspace-write';
  const outsideRoot = join(base, 'outside-root');
  denied(await f.call('setup', { library_root: outsideRoot }), 'FS_SANDBOX_DENIED');
  assert.equal(existsSync(outsideRoot), false);
  const outsideVault = join(base, 'outside-vault');
  mkdirSync(outsideVault);
  writeFileSync(join(f.root, 'settings.json'), JSON.stringify({ version: 1, vault: outsideVault }));
  const status = success(await f.call('status', { library_root: f.root }));
  assert.equal(status.access.can_write, false);
  denied(await f.call('save-candidate', { library_root: f.root, ...candidate('outside-vault') }), 'FS_SANDBOX_DENIED');
  assert.deepEqual(readdirSync(outsideVault), []);
  delete f.services.sandboxPolicy;
  assert.equal(success(await f.call('status', { library_root: f.root })).access.reason_code, 'FILE_POLICY_UNAVAILABLE');
  denied(await f.call('setup', { library_root: f.root }), 'FILE_POLICY_UNAVAILABLE');
  assert.equal(f.requests.length, 0);
});

test('host-fixed root rejects alternate selection and host-fixed vault never follows selector', async () => {
  const initial = fixture();
  const fixed = fixture({ config: { root: initial.root, vault: initial.vault }, seam: true });
  denied(await fixed.call('status', { library_root: fixed.root }), 'LIBRARY_CONFIG_LOCKED');
  success(await fixed.call('status', { library_root: initial.root }));
  denied(await fixed.call('setup', { library_root: initial.root, standalone: true }), 'VAULT_CONFIG_LOCKED');
  const vaultLocked = fixture({ config: { vault: initial.vault }, seam: true });
  assert.equal(success(await vaultLocked.call('status', { library_root: vaultLocked.root })).access.can_write, false);
  denied(await vaultLocked.call('setup', { library_root: vaultLocked.root }), 'FS_SANDBOX_DENIED');
  assert.equal(vaultLocked.requests.length, 0);
});

test('forged JSON authorization and execution properties cannot install internal authorizer', async () => {
  const f = fixture({ seam: true });
  for (const field of ['approved', 'hostApproved', 'authorization', 'authorizer', 'session_id', 'mode']) {
    denied(await f.call('archive', { library_root: f.root, plan_id: 'fixture-plan', [field]: true }), 'INVALID_ARGUMENT');
  }
  const forged = { ...f.execution, authorizer: async () => 'allowed-once', approved: true };
  denied(await f.call('archive', { library_root: f.root, plan_id: 'fixture-plan' }, forged), 'APPROVAL_DENIED');
  assert.equal(f.requests.length, 1);
  assert.equal(f.calls.some(call => call.action === 'archive'), false);
});

test('private authorizer preview and exact-confirm primitives share actual archive operation', async () => {
  const f = fixture();
  success(await f.call('setup', { library_root: f.root }));
  const paper = success(await f.call('save-candidate', { library_root: f.root, ...candidate('private') }));
  const plan = success(await f.call('prepare-archive', { library_root: f.root, paper_id: paper.paper_id }));
  const args = { library_root: f.root, plan_id: plan.plan_id };
  let captured;
  const preview = scopeAuthorization(f.execution, async request => {
    captured = request;
    throw new WorkbenchError('USER_CONFIRMATION_REQUIRED', 'Fixture preview only, no human confirmation.');
  });
  assert.notEqual(preview, f.execution);
  denied(await f.call('archive', args, preview), 'USER_CONFIRMATION_REQUIRED');
  assert.equal(captured.agent, f.execution.agent);
  assert.equal(captured.toolName, 'literature_archive');
  assert.equal(captured.reason.includes(`Workbench root (host-local state): ${f.root}`), true);
  assert.equal(captured.reason.includes(`Effective document vault: ${join(f.root, 'vault')}`), true);
  // Copying or JSON round-tripping the scoped object loses the WeakMap binding.
  denied(await f.call('archive', args, { ...preview }), 'APPROVAL_DENIED');
  const confirm = scopeAuthorization(f.execution, async request => {
    assert.equal(request.toolName, captured.toolName);
    assert.equal(request.reason, captured.reason);
    return 'allowed-once'; // Internal test primitive, NOT browser or human approval.
  });
  success(await f.call('archive', args, confirm));
  assert.equal(f.requests.length, 1, 'only the unscoped copy used native approval');
});

test('private setup confirmation still rechecks file policy after waiting', async () => {
  const f = fixture();
  const scoped = scopeAuthorization(f.execution, async request => {
    assert.equal(request.toolName, 'literature_setup');
    assert.match(request.reason, /does not grant filesystem permissions/);
    f.policy.mode = 'read-only';
    return 'allowed-once';
  });
  denied(await f.call('setup', { library_root: f.root, vault: f.vault }, scoped), 'FS_SANDBOX_DENIED');
  assert.equal(existsSync(f.root), false);
  assert.equal(f.requests.length, 0);
});

test('canonical root and vault symlink escapes deny writes before subprocess or approval', async () => {
  const f = fixture({ seam: true });
  const outside = join(base, 'canonical-outside');
  mkdirSync(outside);
  const link = join(f.workspace, 'outside-link');
  symlinkSync(outside, link, 'dir');
  denied(await f.call('setup', { library_root: join(link, 'library') }), 'FS_SANDBOX_DENIED');
  mkdirSync(f.root);
  writeFileSync(join(f.root, 'settings.json'), JSON.stringify({ version: 1, vault: link }));
  denied(await f.call('save-candidate', { library_root: f.root, ...candidate('symlink') }), 'FS_SANDBOX_DENIED');
  assert.equal(f.calls.length, 0);
  assert.equal(f.requests.length, 0);
  assert.deepEqual(readdirSync(outside), []);
});

test('scoped unchanged setup authorizes initialization while native unchanged setup does not', async () => {
  const f = fixture();
  const args = { library_root: f.root };
  let captured;
  const preview = scopeAuthorization(f.execution, async request => {
    captured = request;
    throw new WorkbenchError('USER_CONFIRMATION_REQUIRED', 'Fixture preview.');
  });
  denied(await f.call('setup', args, preview), 'USER_CONFIRMATION_REQUIRED');
  assert.equal(existsSync(f.root), false);
  assert.match(captured.reason, /initialization \(no configuration change\)/);
  assert.equal(captured.reason.includes('Current configured vault: (standalone)'), true);
  let callbacks = 0;
  const confirm = scopeAuthorization(f.execution, async request => {
    callbacks++;
    assert.equal(request.toolName, captured.toolName);
    assert.equal(request.reason, captured.reason);
    return 'allowed-once';
  });
  assert.equal(success(await f.call('setup', args, confirm)).approval, 'allowed-once');
  assert.equal(callbacks, 1);
  assert.equal(success(await f.call('setup', args)).approval, 'unchanged');
  assert.equal(f.requests.length, 0);
});

test('setup confirmation binds current vault even if another caller already selected desired target', async () => {
  const f = fixture();
  mkdirSync(f.root);
  const a = join(f.workspace, 'VaultA');
  mkdirSync(a);
  writeFileSync(join(f.root, 'settings.json'), JSON.stringify({ version: 1, vault: a }));
  const args = { library_root: f.root, vault: f.vault };
  let reason;
  const preview = scopeAuthorization(f.execution, async request => {
    reason = request.reason;
    throw new WorkbenchError('USER_CONFIRMATION_REQUIRED', 'Fixture preview.');
  });
  denied(await f.call('setup', args, preview), 'USER_CONFIRMATION_REQUIRED');
  assert.equal(reason.includes(`Current configured vault: ${a}`), true);
  assert.equal(reason.includes(`Desired configured vault: ${f.vault}`), true);
  writeFileSync(join(f.root, 'settings.json'), JSON.stringify({ version: 1, vault: f.vault }));
  let callbacks = 0;
  const staleConfirm = scopeAuthorization(f.execution, async request => {
    callbacks++;
    if (request.reason !== reason) throw new WorkbenchError('AUTHORIZATION_CHANGED', 'Fixture intent changed.');
    return 'allowed-once';
  });
  denied(await f.call('setup', args, staleConfirm), 'AUTHORIZATION_CHANGED');
  assert.equal(callbacks, 1, 'changed=false still must consult scoped confirmation');
  assert.deepEqual(readdirSync(f.root), ['settings.json'], 'stale confirmation must not initialize state');
  assert.deepEqual(readdirSync(f.vault), ['.obsidian']);
});

test('archive rechecks effective selected-root settings after authorization wait', async () => {
  const f = fixture({ seam: true });
  mkdirSync(f.root);
  const settings = join(f.root, 'settings.json');
  writeFileSync(settings, JSON.stringify({ version: 1, vault: f.vault }));
  const otherVault = join(f.workspace, 'ChangedVault');
  mkdirSync(otherVault);
  const scoped = scopeAuthorization(f.execution, async request => {
    assert.equal(request.reason.includes(`Effective document vault: ${f.vault}`), true);
    writeFileSync(settings, JSON.stringify({ version: 1, vault: otherVault }));
    return 'allowed-once';
  });
  denied(await f.call('archive', { library_root: f.root, plan_id: 'fixture-plan' }, scoped), 'SETTINGS_CHANGED');
  assert.deepEqual(f.calls.map(call => call.action), ['inspect-plan']);
  assert.equal(f.requests.length, 0);
});

test('actual installed ApprovalService policy=never denies native archive without answerer', {
  skip: !process.env.DSH_PNPM_ROOT && 'Set DSH_PNPM_ROOT for actual installed approval coverage; no live UI is exercised.',
}, async t => {
  const packageRoot = process.env.DSH_PNPM_ROOT;
  const entry = readdirSync(packageRoot).find(name => name.startsWith('@deepseek-ai+dsh-user-approval@'));
  assert.ok(entry);
  const file = join(packageRoot, entry, 'node_modules/@deepseek-ai/dsh-user-approval/lib/index.js');
  const require = createRequire(file);
  const { Context } = await import(pathToFileURL(require.resolve('@deepseek-ai/cordis')).href);
  const { ApprovalService } = await import(pathToFileURL(file).href);
  const ctx = new Context();
  ctx.provide('systemPrompt', { context: () => () => {}, getContextOrder: () => 0 });
  new ApprovalService(ctx, { policy: 'never' });
  const f = fixture();
  ctx.provide('sandboxPolicy', { resolve: () => ({ ...f.policy }) });
  const remove = ctx.on('approval/request', () => assert.fail('never must not ask an answerer'));
  t.after(remove);
  const events = [{ type: 'turn/start', data: { turn: 1 } }];
  f.execution.agent.session = { header: { cwd: f.workspace }, get seq() { return events.length; }, eventAt: seq => events[seq], append: (type, data) => events.push({ type, data }) };
  const defs = createToolDefinitions(ctx);
  const call = (name, args) => defs.find(d => d.name === name).execute({ library_root: f.root, ...args }, f.execution);
  success(await call('literature_setup', {}));
  const paper = success(await call('literature_save_candidate', candidate('never')));
  const plan = success(await call('literature_prepare_archive', { paper_id: paper.paper_id }));
  denied(await call('literature_archive', { plan_id: plan.plan_id }), 'APPROVAL_DENIED');
  assert.equal(events.at(-1).type, 'approval/decided');
  assert.equal(events.at(-1).data.outcome, 'rejected');
  t.diagnostic('Actual ApprovalService(policy=never), fixture session log, real CLI; no live UI approval claimed.');
});

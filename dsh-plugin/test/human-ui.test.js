import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, realpathSync, rmSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createWorkbenchService, createCommand } from '../ui.js';
import { createHumanOperations, registerHumanOperations, HUMAN_ENDPOINTS } from '../human-ui.js';

// Actual operation kernel + fixed Python CLI on the user-designated C mount.
// Peer admission, policy and Kv transport are explicit boundary fixtures. This
// does NOT claim a real browser click, cryptographic credential test, or native
// ApprovalService grant. The installed never service is covered in core tests.
const parent = '/mnt/c/Documents/tmp';
const signal = () => new AbortController().signal;
function fingerprint(root) {
  if (!existsSync(root)) return null;
  const walk = (at, prefix = '') => Object.fromEntries(readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).map(entry => {
    const path = join(at, entry.name);
    assert.equal(entry.isSymbolicLink(), false);
    return [prefix + entry.name, entry.isDirectory() ? walk(path) : createHash('sha256').update(readFileSync(path)).digest('hex')];
  }));
  return walk(root);
}
function fixture(t, { mode = 'workspace-write', lifetimeMs = 120000, maxPending = 64 } = {}) {
  assert.equal(realpathSync(parent), parent, 'User-designated directory must really exist; no fallback.');
  const base = mkdtempSync(join(parent, 'literature-human-ui-'));
  const workspace = join(base, 'workspace'); mkdirSync(workspace);
  const root = join(workspace, 'library');
  const peer = { id: 'browser-peer', principal: { kind: 'owner' }, interactions: 'answer', signal: signal() };
  const agents = new Map(['session-a', 'session-b'].map(id => [id, { id, session: { header: { cwd: workspace } } }]));
  const receipts = new Map();
  const stats = { nativeRequests: 0, open: 0, closed: 0, unregister: 0, routes: [] };
  const state = { mode, workspaceRoot: workspace, time: Date.now(), available: true, backend: true, onPut: null, admit: null };
  const unit = {
    async loadAll() { return { tables: { receipts: Object.fromEntries(receipts) }, global: undefined }; },
    async putRecord(table, id, value) { assert.equal(table, 'receipts'); if (state.onPut) await state.onPut(value); receipts.set(id, structuredClone(value)); },
    async close() { stats.closed++; },
  };
  const ctx = {
    get(key) {
      if (key === 'sandboxPolicy' && state.available) return { resolve: () => ({ mode: state.mode, workspaceRoot: state.workspaceRoot }) };
      if (key === 'approval') return { request: async () => { stats.nativeRequests++; return 'rejected'; } };
    },
    connection: { browserPeer: peer, admit: request => state.admit ? state.admit(request) : { peer }, fetch: {
      register(route) {
        assert.match(route.path, /^\/api\/literature-workbench\.(prepare|confirm|cancel)$/);
        assert.deepEqual(route.methods, ['POST']); assert.equal(route.requestBody, 'buffered');
        stats.routes.push(route); return async () => { stats.unregister++; };
      },
    }, rpc: {
      // The API Gateway already owns the one shared '/api' interceptor.
      intercept() { throw new Error('connection: shared RPC channel "/api" already has an interceptor'); },
      handle() { throw new Error('rpc.handle requires a webServer scope this host does not expose here'); },
    } },
    sessionController: { async resolveAgent(id) { return agents.has(id) ? { agent: agents.get(id) } : { error: { code: 'session/not-found', message: 'Unknown session.' } }; } },
    storage: { backend: {
      names: () => state.backend ? ['json'] : [],
      get(name) { assert.equal(name, 'json'); return { kv: { async open(descriptor) {
        assert.equal(descriptor.name, 'literature_workbench_user_confirmations'); assert.deepEqual(descriptor.tables, ['receipts']);
        stats.open++; return unit;
      } } }; },
    } },
  };
  const service = createWorkbenchService(ctx, { root });
  const operations = createHumanOperations(ctx, service, { now: () => state.time, lifetimeMs, maxPending });
  const request = (kind, body, as = peer, callSignal = signal()) => operations.handle(HUMAN_ENDPOINTS[kind], body, callSignal, as);
  const prepare = (action = 'setup', args = {}, sessionId = 'session-a') => request('prepare', { sessionId, action, args });
  const confirm = (plan, sessionId = 'session-a') => request('confirm', { sessionId, confirmationId: plan.confirmation_id });
  const direct = (action, args = {}) => service.execute(action, args, { agent: agents.get('session-a'), callId: 'native-fixture', signal: signal() });
  const preview = async (action = 'setup', args = {}) => {
    const reply = await prepare(action, args); assert.equal(reply.ok, true, JSON.stringify(reply));
    assert.equal(reply.value.ok, true, JSON.stringify(reply));
    assert.ok(reply.value.data.confirmation, JSON.stringify(reply)); return reply.value.data.confirmation;
  };
  t.after(async () => {
    await operations.dispose();
    assert.equal(realpathSync(base), base); assert.equal(dirname(base), parent); assert.match(base.slice(parent.length + 1), /^literature-human-ui-/);
    rmSync(base, { recursive: true });
  });
  return { base, workspace, root, ctx, peer, state, stats, receipts, service, operations, request, prepare, confirm, direct, preview };
}
const code = reply => reply.ok ? reply.value.error?.code : reply.error?.code;
const value = reply => { assert.equal(reply.ok, true, JSON.stringify(reply)); assert.equal(reply.value.ok, true, JSON.stringify(reply)); return reply.value.data; };

for (const mode of ['workspace-write', 'danger-full-access']) test(`explicit browser confirmation works idle under ${mode}, without model approval or mode changes`, async t => {
  const f = fixture(t, { mode });
  const plan = await f.preview();
  assert.match(plan.preview, /Initialize|initializ/i);
  assert.equal(fingerprint(f.root), null); assert.equal(f.stats.open, 0); assert.equal(f.receipts.size, 0);
  const result = value(await f.confirm(plan));
  assert.equal(result.initialized, true); assert.equal(result.authorization.source, 'authenticated-browser-user');
  assert.equal(result.approval, 'browser-user-confirmed'); assert.equal(f.stats.nativeRequests, 0); assert.equal(f.state.mode, mode);
  assert.equal(f.receipts.size, 2);
  const records = [...f.receipts.values()];
  assert.deepEqual(records.map(record => record.kind), ['confirmed', 'completed']);
  assert.ok(records.every(record => record.intent_sha256 === plan.intent_sha256));
  assert.equal(JSON.stringify(records).includes(plan.confirmation_id), false, 'Never persist replayable confirmation IDs.');
  const before = fingerprint(f.root);
  assert.equal(code(await f.confirm(plan)), 'CONFIRMATION_INVALID'); assert.deepEqual(fingerprint(f.root), before);
});

test('rejects absent, non-browser owner, copied peer, non-owner and noninteractive authority before business calls', async t => {
  const f = fixture(t);
  for (const peer of [undefined, { ...f.peer, id: 'api-owner' }, { ...f.peer }, { ...f.peer, principal: { kind: 'api' } }, { ...f.peer, interactions: 'none' }]) {
    const reply = await f.operations.handle(HUMAN_ENDPOINTS.prepare, { sessionId: 'session-a', action: 'setup', args: {} }, signal(), peer);
    assert.equal(code(reply), 'BROWSER_CONFIRMATION_ONLY');
  }
  assert.equal(fingerprint(f.root), null); assert.equal(f.stats.open, 0);
});

test('read-only, outside workspace and missing policy never create a preview or write', async t => {
  const f = fixture(t);
  for (const apply of [() => { f.state.mode = 'read-only'; }, () => { f.state.mode = 'workspace-write'; f.state.workspaceRoot = f.base + '/narrow'; mkdirSync(f.state.workspaceRoot); }, () => { f.state.available = false; }]) {
    apply(); const reply = await f.prepare(); assert.ok(['FS_SANDBOX_DENIED', 'FILE_POLICY_UNAVAILABLE'].includes(code(reply)), JSON.stringify(reply));
    assert.equal(fingerprint(f.root), null); assert.equal(f.stats.open, 0); assert.equal(f.stats.nativeRequests, 0);
  }
});

test('out-of-workspace target vault is denied even when state root is inside workspace', async t => {
  const f = fixture(t); const vault = join(f.base, 'external-vault'); mkdirSync(vault);
  assert.equal(code(await f.prepare('setup', { vault })), 'FS_SANDBOX_DENIED');
  assert.equal(fingerprint(f.root), null); assert.deepEqual(fingerprint(vault), {}); assert.equal(f.receipts.size, 0);
});

test('native never remains denied while same operation has a separate browser-user confirmation', async t => {
  const f = fixture(t, { mode: 'danger-full-access' });
  assert.equal((await f.direct('setup')).ok, true);
  const vault = join(f.workspace, 'existing-vault'); mkdirSync(vault);
  const before = fingerprint(f.root);
  assert.equal((await f.direct('setup', { vault })).error.code, 'APPROVAL_DENIED');
  assert.deepEqual(fingerprint(f.root), before); assert.equal(f.stats.nativeRequests, 1);
  const plan = await f.preview('setup', { vault }); value(await f.confirm(plan));
  assert.equal((await f.direct('status')).data.vault, vault); assert.equal(f.stats.nativeRequests, 1);
});

test('confirmation payload cannot forge authority, swap args or target another session', async t => {
  const f = fixture(t); const plan = await f.preview();
  assert.equal(code(await f.request('confirm', { sessionId: 'session-b', confirmationId: plan.confirmation_id })), 'CONFIRMATION_INVALID');
  assert.equal(code(await f.request('confirm', { sessionId: 'session-a', confirmationId: plan.confirmation_id, args: { vault: f.base }, approved: true })), 'INVALID_ARGUMENT');
  assert.equal(code(await f.prepare('setup', { hostApproved: true })), 'INVALID_ARGUMENT');
  assert.equal(code(await f.request('confirm', { sessionId: 'session-a', confirmationId: 'a'.repeat(43) })), 'CONFIRMATION_INVALID');
  const command = createCommand(f.service);
  const reply = await command.handler({ agent: { session: { header: { cwd: f.workspace } } }, commandId: 'forgery', rawInput: `confirm ${JSON.stringify({ confirmationId: plan.confirmation_id })}`, signal: signal() });
  assert.equal(JSON.parse(reply.text).error.code, 'INVALID_ACTION'); assert.equal(fingerprint(f.root), null);
  value(await f.confirm(plan));
});

test('cancel, expiration and already-aborted calls never grant or initialize', async t => {
  const f = fixture(t, { lifetimeMs: 100 }); const plan = await f.preview();
  assert.equal(value(await f.request('cancel', { sessionId: 'session-a', confirmationId: plan.confirmation_id })).cancelled, true);
  assert.equal(code(await f.confirm(plan)), 'CONFIRMATION_INVALID');
  const expired = await f.preview(); f.state.time += 101;
  assert.equal(code(await f.confirm(expired)), 'CONFIRMATION_EXPIRED');
  const aborted = new AbortController(); aborted.abort();
  assert.equal(code(await f.request('prepare', { sessionId: 'session-a', action: 'setup', args: {} }, f.peer, aborted.signal)), 'CANCELLED');
  assert.equal(fingerprint(f.root), null); assert.equal(f.receipts.size, 0);
});

test('parallel replay has exactly one successful consumer', async t => {
  const f = fixture(t); const plan = await f.preview();
  const replies = await Promise.all([f.confirm(plan), f.confirm(plan)]);
  assert.equal(replies.filter(reply => reply.ok && reply.value.ok).length, 1);
  assert.equal(replies.filter(reply => code(reply) === 'CONFIRMATION_INVALID').length, 1);
  assert.equal(f.receipts.size, 2);
});

test('policy downgrade before confirmation stops before authority and consumes stale plan', async t => {
  const f = fixture(t); const plan = await f.preview(); f.state.mode = 'read-only';
  assert.equal(code(await f.confirm(plan)), 'FS_SANDBOX_DENIED');
  assert.equal(fingerprint(f.root), null); assert.equal(f.receipts.size, 0);
  assert.equal(code(await f.confirm(plan)), 'CONFIRMATION_INVALID');
});

test('policy downgrade during durable confirmation wait is rechecked before file mutation', async t => {
  const f = fixture(t); const plan = await f.preview();
  f.state.onPut = async record => { if (record.kind === 'confirmed') f.state.mode = 'read-only'; };
  assert.equal(code(await f.confirm(plan)), 'FS_SANDBOX_DENIED');
  assert.equal(fingerprint(f.root), null);
  assert.deepEqual([...f.receipts.values()].map(record => [record.kind, record.ok]), [['confirmed', undefined], ['completed', false]]);
});

test('changed current vault invalidates old UI plan before any further library writes', async t => {
  const f = fixture(t); assert.equal((await f.direct('setup')).ok, true);
  const a = join(f.workspace, 'vault-a'); const b = join(f.workspace, 'vault-b'); mkdirSync(a); mkdirSync(b);
  const planA = await f.preview('setup', { vault: a });
  const planB = await f.preview('setup', { vault: b }); value(await f.confirm(planB));
  const before = fingerprint(f.root);
  assert.equal(code(await f.confirm(planA)), 'CONFIRMATION_CHANGED'); assert.deepEqual(fingerprint(f.root), before);
  assert.deepEqual(fingerprint(a), {}); assert.equal((await f.direct('status')).data.vault, b);
});

test('real CLI archive uses exact preview and browser confirmation, never native approval', async t => {
  const f = fixture(t); assert.equal((await f.direct('setup')).ok, true);
  const candidate = await f.direct('save-candidate', { title: 'Isolated UI fixture — not a research reference', authors: ['Fixture'],
    source_url: 'https://example.org/isolated-ui-fixture', abstract: 'Controlled test fixture.', topics: [], publication_status: 'unknown', relevance_reason: 'Testing only.' });
  assert.equal(candidate.ok, true, JSON.stringify(candidate));
  const prepared = await f.direct('prepare-archive', { paper_id: candidate.data.paper_id }); assert.equal(prepared.ok, true, JSON.stringify(prepared));
  const plan = await f.preview('archive', { plan_id: prepared.data.plan_id });
  assert.ok(plan.preview.includes(prepared.data.content_sha256));
  assert.equal((await f.direct('list', { status: 'archived' })).data.total, 0);
  value(await f.confirm(plan));
  assert.equal((await f.direct('list', { status: 'archived' })).data.total, 1); assert.equal(f.stats.nativeRequests, 0);
});

test('audit unavailable or failed cannot authorize data writes; outcome failure never disguises a completed write', async t => {
  const f = fixture(t); f.state.backend = false;
  assert.equal(code(await f.prepare()), 'CONFIRMATION_AUDIT_UNAVAILABLE'); assert.equal(fingerprint(f.root), null);
  f.state.backend = true; const first = await f.preview();
  f.state.onPut = async () => { throw new Error('controlled audit failure'); };
  assert.equal(code(await f.confirm(first)), 'CONFIRMATION_AUDIT_UNAVAILABLE'); assert.equal(fingerprint(f.root), null);
  f.state.onPut = async record => { if (record.kind === 'completed') throw new Error('controlled completion failure'); };
  const second = await f.preview(); const result = value(await f.confirm(second));
  assert.equal(result.initialized, true); assert.match(result.authorization.audit_warning, /Do not repeat/);
});

test('request bounds, disposed controller and pending limit fail closed', async t => {
  const f = fixture(t, { maxPending: 1 });
  const p = await f.preview(); assert.equal(code(await f.prepare()), 'CONFIRMATION_BUSY');
  assert.equal(code(await f.operations.handle('unknown', {}, signal(), f.peer)), 'INVALID_ACTION');
  assert.equal(code(await f.prepare('setup', { huge: 'x'.repeat(1024 * 1024) })), 'INVALID_ARGUMENT');
  await f.operations.dispose(); assert.equal(code(await f.confirm(p)), 'CANCELLED'); assert.equal(fingerprint(f.root), null);
});

test('host plugin never claims the Gateway interceptor or an unusable rpc.handle channel', () => {
  const source = readFileSync(new URL('../ui.js', import.meta.url), 'utf8');
  assert.equal(/rpc\.intercept\(/.test(source), false);
  assert.equal(/rpc\.handle\(/.test(source), false);
  assert.ok(source.includes("ctx.inject(['connection', 'sessionController', 'storage']"));
});

test('exact /api routes authenticate, bind the browser Peer, echo rpcId and unload invalidates plans', async t => {
  const f = fixture(t); const dispose = registerHumanOperations(f.ctx, f.service);
  assert.deepEqual(f.stats.routes.map(route => route.path).sort(), Object.values(HUMAN_ENDPOINTS).map(endpoint => `/api/${endpoint}`).sort());
  const post = async (endpoint, envelope) => {
    const route = f.stats.routes.find(item => item.path === `/api/${endpoint}`);
    const response = await route.fetch(new Request(`http://dsh.internal/api/${endpoint}`, { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(envelope) }));
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const envelope = (kind, payload, rpcId = 'fixture-rpc') => ({ type: 'client-request', rpcId, method: HUMAN_ENDPOINTS[kind], payload });

  const preview = await post(HUMAN_ENDPOINTS.prepare, envelope('prepare', { sessionId: 'session-a', action: 'setup', args: {} }));
  assert.equal(preview.status, 200); assert.equal(preview.body.type, 'server-response'); assert.equal(preview.body.rpcId, 'fixture-rpc');
  assert.equal(preview.body.result.ok, true); const plan = preview.body.result.value.data.confirmation;
  assert.ok(plan.confirmation_id);

  f.state.admit = () => ({ rejection: 401 });
  assert.equal((await post(HUMAN_ENDPOINTS.prepare, envelope('prepare', {}))).status, 401);
  const apiPeer = { id: 'api-peer', principal: { kind: 'owner' }, interactions: 'answer', signal: signal() };
  f.state.admit = () => ({ peer: apiPeer });
  assert.equal((await post(HUMAN_ENDPOINTS.confirm, envelope('confirm', { sessionId: 'session-a', confirmationId: plan.confirmation_id }))).status, 403);
  f.state.admit = () => ({ peer: f.peer });

  const mismatched = await post(HUMAN_ENDPOINTS.prepare, { type: 'client-request', rpcId: 'r2', method: HUMAN_ENDPOINTS.cancel, payload: {} });
  assert.equal(mismatched.body.result.ok, false); assert.equal(mismatched.body.result.error.code, 'INVALID_REQUEST');
  const garbage = await post(HUMAN_ENDPOINTS.prepare, { nope: true });
  assert.equal(garbage.body.result.error.code, 'INVALID_REQUEST');

  await dispose(); assert.equal(f.stats.unregister, 3);
  const after = await post(HUMAN_ENDPOINTS.confirm, envelope('confirm', { sessionId: 'session-a', confirmationId: plan.confirmation_id }));
  assert.equal(after.body.result.error.code, 'CANCELLED'); assert.equal(fingerprint(f.root), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Production factory, protocol boundary fixtures only: no React hooks, DOM,
// browser, human approval, live session, profile, filesystem writes or real vault.
const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
const start = source.indexOf('    function createHumanTransport(ctx) {');
const end = source.indexOf('    // Pure transport factory:', start);
assert.ok(start >= 0 && end > start);
const createHumanTransport = vm.runInNewContext(`(${source.slice(start, end).trim()})`, { AbortController });
const confirmation = (changes = {}) => ({
  confirmation_id: 'fixture-private-id-not-real-authority',
  session_id: 'fixture-session', action: 'setup', preview: 'FICTIONAL exact preview <script>inert text</script>',
  intent_sha256: 'a'.repeat(64), expires_at: new Date(Date.now() + 600000).toISOString(), ...changes,
});
const success = data => ({ ok: true, value: { ok: true, data } });
function fixture(response = success({ confirmation: confirmation() })) {
  const calls = [];
  const leases = { acquired: 0, released: 0, ready: 0, active: 0 };
  let next = response;
  const transport = createHumanTransport({
    connection: { rpc: { async call(channel, endpoint, payload, signal) {
      assert.ok(signal instanceof AbortSignal, 'Every request has a real cancellation signal.');
      assert.equal(leases.active, endpoint.endsWith('.cancel') ? 0 : 1, 'Operation retains the selected session until response.');
      calls.push({ channel, endpoint, payload: JSON.parse(JSON.stringify(payload)), signal });
      return typeof next === 'function' ? next({ channel, endpoint, payload, signal }) : next;
    } } },
    sessions: { async using(sessionId, options, callback) {
      assert.equal(sessionId, 'fixture-session'); assert.equal(options.source, 'controllerOperation');
      leases.acquired++; leases.active++;
      try { return await callback({ ready: Promise.resolve().then(() => { leases.ready++; }) }); }
      finally { leases.active--; leases.released++; }
    } },
    remote: { commands: { execute: () => assert.fail('Human confirmation IDs must never enter ordinary commands.') } },
  });
  return { transport, calls, leases, reply: value => { next = value; } };
}
const rejectsCode = (operation, code) => assert.rejects(operation, error => error.code === code);

test('prepare uses fixed user-only endpoint, exact selected root and real signal; never auto-confirms', async () => {
  const f = fixture();
  const signal = new AbortController().signal;
  const args = { library_root: '/fixture/explicit/library', vault: '/fixture/existing/vault' };
  const data = await f.transport.prepare('fixture-session', 'setup', args, signal);
  assert.equal(data.confirmation.preview, confirmation().preview);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.calls[0], { channel: '/api', endpoint: 'literature-workbench.prepare', payload: { sessionId: 'fixture-session', action: 'setup', args }, signal });
  // Plugin-owned exact route on /api; the Gateway claims only its own endpoints.
  assert.equal(f.calls[0].endpoint.startsWith('literature-workbench.'), true);
  assert.equal(f.calls.some(call => call.endpoint.endsWith('.confirm')), false);
});

test('confirm sends only session and private ID when explicitly invoked', async () => {
  const f = fixture(success({ archived: true, target: 'Literature/20-papers/fixture.md' }));
  const signal = new AbortController().signal;
  const result = await f.transport.confirm('fixture-session', 'fixture-confirm-once', signal);
  assert.equal(result.archived, true);
  assert.deepEqual(f.calls[0], { channel: '/api', endpoint: 'literature-workbench.confirm', payload: { sessionId: 'fixture-session', confirmationId: 'fixture-confirm-once' }, signal });
  assert.equal(JSON.stringify(result).includes('fixture-confirm-once'), false);
  assert.equal(f.calls.length, 1);
});

test('cancel sends only cancel endpoint and cannot confirm or fall back to command', async () => {
  const f = fixture(success({ cancelled: true }));
  const signal = new AbortController().signal;
  assert.equal((await f.transport.cancel('fixture-session', 'fixture-cancel-only', signal)).cancelled, true);
  assert.deepEqual(f.calls.map(call => call.endpoint), ['literature-workbench.cancel']);
  assert.deepEqual(f.calls[0].payload, { sessionId: 'fixture-session', confirmationId: 'fixture-cancel-only' });
  assert.equal(f.calls[0].signal, signal);
});

test('archive prepare keeps plan and selected root as business arguments, not authority fields', async () => {
  const f = fixture(success({ confirmation: confirmation({ action: 'archive' }) }));
  const args = { library_root: '/fixture/library', plan_id: 'fixture-plan' };
  await f.transport.prepare('fixture-session', 'archive', args);
  assert.deepEqual(f.calls[0].payload, { sessionId: 'fixture-session', action: 'archive', args });
  assert.equal(Object.hasOwn(f.calls[0].payload, 'approved'), false);
});

test('unsupported prepare actions fail before any RPC', async () => {
  const f = fixture();
  for (const action of ['save-settings', 'init', 'confirm', 'save-candidate', 'status']) {
    await rejectsCode(f.transport.prepare('fixture-session', action, {}), 'INVALID_ACTION');
  }
  assert.equal(f.calls.length, 0);
});

test('transport and business failures are preserved without retry or fallback', async () => {
  const f = fixture({ ok: false, error: { code: 'ACCESS_DENIED', message: 'Fixture peer rejected.' } });
  await rejectsCode(f.transport.prepare('fixture-session', 'setup'), 'ACCESS_DENIED');
  f.reply({ ok: true, value: { ok: false, error: { code: 'FS_SANDBOX_DENIED', message: 'Fixture root outside workspace.' } } });
  await rejectsCode(f.transport.prepare('fixture-session', 'setup'), 'FS_SANDBOX_DENIED');
  f.reply(() => { throw new Error('Fixture connection lost'); });
  await assert.rejects(f.transport.confirm('fixture-session', 'fixture-once'), /Fixture connection lost/);
  assert.equal(f.calls.length, 3, 'Each explicit request makes exactly one RPC.');
});

test('malformed connection and business envelopes fail closed with bounded errors', async () => {
  const f = fixture();
  for (const response of [null, {}, { ok: false }, { ok: 'true' }, { ok: true },
    { ok: true, value: null }, { ok: true, value: {} }, { ok: true, value: { ok: false } },
    { ok: true, value: { ok: true } }, { ok: true, value: { ok: 'true', data: {} } }]) {
    f.reply(response);
    await rejectsCode(f.transport.prepare('fixture-session', 'setup'), 'INVALID_RESPONSE');
  }
  assert.equal(f.calls.length, 10);
});

test('preview validates exact session, action, bounded fields and expiration', async () => {
  const f = fixture();
  for (const changes of [
    { session_id: 'other-session' }, { action: 'archive' }, { confirmation_id: '' },
    { preview: null }, { intent_sha256: 'bad' }, { intent_sha256: null },
    { expires_at: 'not-a-date' }, { expires_at: '2000-01-01T00:00:00Z' },
  ]) {
    f.reply(success({ confirmation: confirmation(changes) }));
    await rejectsCode(f.transport.prepare('fixture-session', 'setup'), 'INVALID_RESPONSE');
  }
  f.reply(success({ confirmation: null }));
  await rejectsCode(f.transport.prepare('fixture-session', 'setup'), 'INVALID_RESPONSE');
});

test('actual AbortController cancellation is checked before and after carrier wait', async () => {
  const f = fixture();
  const before = new AbortController();
  before.abort();
  await rejectsCode(f.transport.prepare('fixture-session', 'setup', {}, before.signal), 'CANCELLED');
  assert.equal(f.calls.length, 0);
  const during = new AbortController();
  f.reply(() => { during.abort(); return success({ confirmation: confirmation() }); });
  await rejectsCode(f.transport.prepare('fixture-session', 'setup', {}, during.signal), 'CANCELLED');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].signal, during.signal);
});

test('operation leases release on success and failure; cancellation does not need an agent', async () => {
  const f = fixture();
  await f.transport.prepare('fixture-session', 'setup');
  assert.deepEqual(f.leases, { acquired: 1, released: 1, ready: 1, active: 0 });
  f.reply({ ok: false, error: { code: 'fixture-failure', message: 'Controlled carrier failure.' } });
  await rejectsCode(f.transport.confirm('fixture-session', 'fixture-private-id'), 'fixture-failure');
  assert.deepEqual(f.leases, { acquired: 2, released: 2, ready: 2, active: 0 });
  f.reply(success({ cancelled: true }));
  await f.transport.cancel('fixture-session', 'fixture-private-id');
  assert.equal(f.leases.acquired, 2);
});

test('confirm cannot return a new preview token into ordinary result rendering', async () => {
  const f = fixture();
  await rejectsCode(f.transport.confirm('fixture-session', 'fixture-private-id'), 'INVALID_RESPONSE');
  assert.equal(f.calls.length, 1);
});

test('source wiring separates explicit confirmation, location selection and all mutation guards', () => {
  assert.ok(source.includes('rpc.call(\'/api\', `literature-workbench.${operation}`'));
  assert.equal(/rpc\.intercept\(/.test(source), false, 'The client must never claim the Gateway-owned /api interceptor.');
  assert.match(source, /inject:\s*\[[^\]]*'connection'/);
  assert.ok(source.includes('status?.access?.can_write !== true || Boolean(confirmation)'));
  assert.ok(source.includes("if (action !== 'read' && writeBlocked) return"));
  assert.ok(source.includes("if (action === 'setup' || action === 'archive')"));
  assert.ok(source.includes('human.prepare(sessionId, action, withRoot(args))'));
  const save = source.slice(source.indexOf('          const save ='), source.indexOf('          const confirmPending ='));
  assert.equal(save.includes('human.confirm('), false, 'Prepare branch never automatically confirms.');
  for (const label of ['initialize', 'export', 'prepare', 'archive', 'attach', 'standalone']) {
    assert.ok(source.includes(`writeButton(t('${label}')`), label);
  }
  for (const action of ['save-candidate', 'save-project', 'save-reading', 'save-digest']) {
    assert.ok(source.includes(`form('${action}'`));
  }
  assert.ok(source.includes("action: 'link-project'"));
  assert.ok(source.includes('onSave: save, busy: writeBlocked'));
  assert.ok(source.includes("action === 'read' ? busy || !sessionId : writeBlocked"));
  assert.ok(source.includes('[sessionId, libraryRoot]'));
  assert.ok(source.includes('generation.current++; discardPending()'));
  assert.ok(source.includes('human.cancel(previous.session_id, previous.confirmation_id)'));
  assert.ok(source.includes('if (output?.confirmation) void human.cancel('));
  assert.ok(source.includes('confirmation.session_id !== sessionId || pendingConfirmation.current !== confirmation'));
  assert.ok(source.includes("...(libraryRoot ? { library_root: libraryRoot } : {})"));
  assert.ok(source.includes('chooseRoot(`${status.access.workspace_root'));
  assert.ok(source.includes('setRootInput(selected)'));
  assert.equal(/sessionStorage|localStorage/.test(source), false, 'Confirmation IDs are not persisted.');
  const rendered = source.slice(source.indexOf("            confirmation && h('section'"), source.indexOf("            result && h('section'"));
  assert.ok(rendered.includes('confirmation.preview'));
  assert.ok(rendered.includes('confirmation.intent_sha256'));
  assert.equal(rendered.includes('confirmation_id'), false);
  assert.equal(/dangerouslySetInnerHTML|document\.body/.test(source), false);
  assert.equal(source.includes('Return to the conversation to answer approval requests'), false);
});

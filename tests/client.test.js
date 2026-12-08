import test from 'node:test';
import assert from 'node:assert/strict';

const registrations = [];
globalThis.window = { __ModuleLoader__: { load(registration) { registrations.push(registration); } } };
globalThis.window.__ModuleLoader__.mode = 'queue';
await import('../client.js');

const registration = registrations[0];
const fakeReact = {
  createElement: () => null,
  useState: () => [undefined, () => {}],
  useEffect: () => {},
  useRef: () => ({ current: null }),
  Fragment: 'fragment',
};
const plugin = registration.factory((name) => {
  assert.equal(name, 'react');
  return fakeReact;
});

const callWith = (impl) => {
  const ctx = { connection: { rpc: { call: impl } } };
  return plugin.createTransport(ctx);
};

test('client plugin registers the expected module face', () => {
  assert.equal(registration.id, '@bunnylutts/dsh-literature-workbench');
  assert.deepEqual(plugin.inject, ['slots', 'connection']);
  assert.equal(typeof plugin.apply, 'function');
});

test('client transport consumes the Connection RPC result contract', async () => {
  const request = callWith(async (channel, endpoint, payload) => {
    assert.equal(channel, '/api');
    assert.equal(endpoint, 'literature-workbench.rpc');
    assert.deepEqual(payload, { op: 'status', args: {} });
    return { ok: true, value: { configured: true } };
  });
  assert.deepEqual(await request('status'), { configured: true });
});

test('client transport surfaces RPC failures and transport errors', async () => {
  const failed = callWith(async () => ({ ok: false, error: { code: 'NOT_CONFIGURED', message: 'no vault' } }));
  await assert.rejects(() => failed('status'), (error) => error.code === 'NOT_CONFIGURED' && error.message === 'no vault');

  const broken = callWith(async () => { throw new Error('HTTP 500'); });
  await assert.rejects(() => broken('status'), (error) => error.code === 'TRANSPORT_FAILED' && /HTTP 500/.test(error.message));

  const missing = callWith(async () => undefined);
  await assert.rejects(() => missing('status'), (error) => error.code === 'REQUEST_FAILED');
});

test('client transport refuses a client without the rpc service', async () => {
  const request = plugin.createTransport({});
  await assert.rejects(() => request('status'), (error) => error.code === 'TRANSPORT_UNAVAILABLE');
});

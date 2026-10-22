import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { createCommand, createWorkbenchService } from '../ui.js';

const pnpm = process.env.DSH_PNPM_ROOT;
const skip = !pnpm && 'Set DSH_PNPM_ROOT to run real Cordis/CommandRuntime integration.';
const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
// Execute the production transport function verbatim, without evaluating a
// React component, faking React hooks, creating a DOM or claiming visual tests.
const start = source.indexOf('    function createTransport(ctx) {');
const end = source.indexOf('\n    return {', start);
assert.ok(start >= 0 && end > start);
const createTransport = vm.runInNewContext(`(${source.slice(start, end).trim()})`);
const dependencies = [.../inject:\s*\[([^\]]+)\]/.exec(source)[1].matchAll(/'([^']+)'/g)].map(match => match[1]);

async function runtime() {
  const installed = readdirSync(pnpm).find(entry => entry.startsWith('@deepseek-ai+dsh-commands@'));
  assert.ok(installed, 'The real installed commands package is required.');
  const path = join(pnpm, installed, 'node_modules/@deepseek-ai/dsh-commands/lib/index.js');
  const require = createRequire(path);
  const { Context } = await import(pathToFileURL(require.resolve('@deepseek-ai/cordis')).href);
  const { CommandRuntime } = await import(pathToFileURL(path).href);
  const { TYPERT_REMOTE } = await import(pathToFileURL(join(dirname(path), 'typert.remote-client.js')).href);
  const installedFile = (prefix, name, file) => join(pnpm, readdirSync(pnpm).find(entry => entry.startsWith(prefix)), 'node_modules', name, 'lib', file);
  const { TypertRegistry } = await import(pathToFileURL(installedFile('@deepseek-ai+dsh-typert-registry@', '@deepseek-ai/dsh-typert-registry', 'index.js')).href);
  const gateway = await import(pathToFileURL(installedFile('@deepseek-ai+dsh-api-gateway@', '@deepseek-ai/dsh-api-gateway', 'client.node.js')).href);
  return { Context, CommandRuntime, TYPERT_REMOTE, TypertRegistry, gateway };
}

async function harness(t, { omitRemote = false, omitCommands = false } = {}) {
  const { Context, CommandRuntime, TYPERT_REMOTE, TypertRegistry, gateway } = await runtime();
  const base = mkdtempSync('/tmp/literature-client-transport-');
  t.after(() => {
    assert.equal(realpathSync(base), base);
    assert.equal(dirname(base), '/tmp');
    assert.match(base, /^\/tmp\/literature-client-transport-/);
    rmSync(base, { recursive: true });
  });
  const host = new Context();
  host.provide('sandboxPolicy', { resolve: () => ({ mode: 'workspace-write', workspaceRoot: base }) });
  new CommandRuntime(host);
  const service = createWorkbenchService(host, { root: join(base, 'library') });
  const unregister = host.commands.register(createCommand(service));
  const events = [];
  const agent = { session: { header: { cwd: base }, append(type, data) { events.push({ type, data }); } } };
  const signal = new AbortController().signal;
  let responseOverride;
  const stats = { acquired: 0, released: 0, remote: 0 };
  const client = new Context();
  // These are transport/session boundary fixtures, NOT a browser/React emulator.
  const providerScope = await client.plugin({ name: 'literature-test-client-boundaries', apply(provider) {
  provider.provide('slots', {});
  provider.provide('locale', {});
  provider.provide('sessions', {
    async using(id, options, callback) {
      assert.equal(id, 'tmp-session');
      assert.equal(options.source, 'controllerOperation');
      stats.acquired++;
      try { return await callback({ ready: Promise.resolve() }); }
      finally { stats.released++; }
    },
  });
  new TypertRegistry(provider);
  provider.provide('connection', {
    interactions: 'none',
    rpc: {
      open() { assert.fail('Unary command tests must not open streams or WebSockets.'); },
      async call(path, endpoint, payload, requestSignal) {
        assert.equal(path, '/api');
        assert.equal(endpoint, 'commands/execute');
        const { agentId: id, line, submittedAttachments: attachments } = payload.args;
        assert.equal(id, 'tmp-session');
        assert.equal(attachments.length, 0);
        stats.remote++;
        if (responseOverride) return responseOverride();
        const value = await host.commands.execute(agent, line, attachments, requestSignal ?? signal);
        return JSON.parse(JSON.stringify({ ok: true, value }));
      },
    },
  });
  } });
  const gatewayScope = await client.plugin(gateway);
  const contributionScope = await client.plugin({
    name: 'literature-real-generated-command-contribution',
    inject: ['remote', 'typert'],
    async apply(ctx) { await ctx.remote.$mount(TYPERT_REMOTE); },
  });
  let request;
  const scope = client.plugin({
    name: 'literature-production-transport-test',
    inject: dependencies.filter(key => (!omitRemote || key !== 'remote') && (!omitCommands || key !== 'remote.commands')),
    apply(ctx) { request = createTransport(ctx); },
  });
  await scope.inertia;
  assert.equal(scope.state, 2, 'The real Cordis plugin must be ACTIVE.');
  assert.equal(typeof request, 'function');
  t.after(async () => {
    await scope.dispose();
    await contributionScope.dispose();
    await gatewayScope.dispose();
    await providerScope.dispose();
    unregister();
  });
  return { base, events, stats, request: (action, args) => request('tmp-session', action, args), override(fn) { responseOverride = fn; } };
}

test('production Client transport + real Cordis injection + real DSH CommandRuntime + Python use only /tmp', { skip }, async t => {
  const h = await harness(t);
  assert.equal((await h.request('status')).initialized, false);
  await h.request('setup');
  assert.equal((await h.request('status')).initialized, true);
  await h.request('save-candidate', {
    title: 'TEST ONLY transport fixture', authors: [], year: 2025,
    source_url: 'https://example.invalid/test-only-transport',
    abstract: 'Test-only source text.', publication_status: 'unknown', relevance_reason: 'Isolated integration fixture.',
  });
  const listing = await h.request('list', { limit: 100 });
  assert.equal(listing.total, 1);
  const paper = await h.request('read', { paper_id: listing.papers[0].paper_id });
  assert.ok(paper);
  assert.equal(paper.candidate.authors.length, 0, 'Unknown authors are supported.');
  assert.equal(h.stats.acquired, h.stats.released);
  assert.equal(h.stats.remote, h.stats.acquired);
  const runs = h.events.filter(event => event.type === 'command/run');
  const done = h.events.filter(event => event.type === 'command/done');
  assert.equal(runs.length, 6);
  assert.equal(done.length, runs.length);
  assert.ok(runs.every(event => !Object.hasOwn(event.data, 'args')), 'Raw command inputs must not be logged.');
  assert.deepEqual(runs.map(event => event.data.commandId), done.map(event => event.data.commandId));
});

test('101 tmp-only projects remain discoverable beyond the first page through real Client-to-command transport', { skip, timeout: 30000 }, async t => {
  const h = await harness(t);
  await h.request('setup');
  for (let i = 0; i < 101; i++) {
    const id = `project-${String(i).padStart(3, '0')}`;
    await h.request('save-project', { project_id: id, name: `TEST ONLY ${id}`, research_question: `Fictional fixture ${id}; not real research.` });
  }
  const first = await h.request('list-projects', { limit: 100 });
  assert.equal(first.projects.length, 100);
  assert.equal(first.total, 101);
  assert.equal(first.truncated, true);
  const selected = await h.request('list-projects', { query: 'project-100', limit: 100 });
  assert.equal(selected.projects.length, 1);
  assert.equal(selected.projects[0].project_id, 'project-100');
  assert.equal(selected.total, 1);
  assert.equal(selected.truncated, false);
  assert.equal(h.stats.acquired, h.stats.released);
});

test('removing remote from actual injection declaration reproduces the reported error before any remote request', { skip }, async t => {
  const h = await harness(t, { omitRemote: true });
  await assert.rejects(h.request('status'), /cannot get property "remote" without inject/);
  assert.equal(h.stats.remote, 0);
  assert.equal(h.stats.acquired, h.stats.released);
});

test('omitting remote.commands from injection reproduces the namespace error with the actual gateway', { skip }, async t => {
  const h = await harness(t, { omitCommands: true });
  await assert.rejects(h.request('status'), /cannot get property "remote.commands" without inject/);
  assert.equal(h.stats.remote, 0);
  assert.equal(h.stats.acquired, h.stats.released);
});

test('Client transport preserves business errors and releases session on failure', { skip }, async t => {
  const h = await harness(t);
  await assert.rejects(h.request('status', { root: '/tmp/not-authorized' }), error => error.code === 'INVALID_ARGUMENT');
  h.override(() => ({ ok: false, error: { code: 'ACCESS_DENIED', message: 'fixture access denial' } }));
  await assert.rejects(h.request('status'), error => error.code === 'ACCESS_DENIED');
  h.override(() => { throw new Error('fixture disconnection'); });
  await assert.rejects(h.request('status'), error => error.code === 'gateway/internal' && /fixture disconnection/.test(error.message));
  assert.equal(h.stats.acquired, h.stats.released);
});

test('Client transport rejects unavailable, malformed and structurally invalid command replies', { skip }, async t => {
  const h = await harness(t);
  for (const text of ['not JSON', 'null', '{}', '{"ok":false}', '{"ok":true}', '{"ok":"yes","data":{}}']) {
    h.override(() => ({ ok: true, value: { result: { kind: 'success', text } } }));
    await assert.rejects(h.request('status'), error => error.code === 'INVALID_RESPONSE', text);
  }
  h.override(() => ({ ok: true }));
  await assert.rejects(h.request('status'), error => error.code === 'COMMAND_UNAVAILABLE');
  assert.equal(h.stats.acquired, h.stats.released);
});

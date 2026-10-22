import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, existsSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createToolDefinitions, resolveConfig, executeCli } from '../index.js';

const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
const script = fileURLToPath(new URL('../../bin/literature.py', import.meta.url));

function isolatedLibrary(t, { initialize = true } = {}) {
  mkdirSync(validation, { recursive: true });
  const root = mkdtempSync(join(validation, 'cli-test-'));
  t.after(() => {
    // Explicitly verify the exact absolute temporary target before recursive removal.
    assert.equal(realpathSync(root), root);
    assert.equal(dirname(root), validation);
    assert.match(root.slice(validation.length + 1), /^cli-test-/);
    rmSync(root, { recursive: true });
  });
  if (!initialize) return root;
  const init = spawnSync('python3', [script, '--root', root, 'init'], {
    input: '{}', encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(init.status, 0, init.stderr || init.stdout);
  assert.equal(JSON.parse(init.stdout).ok, true);
  return root;
}

const context = () => ({ agent: { session: {} }, callId: 'cli-integration', signal: new AbortController().signal });

test('real CLI subprocess round-trip preserves controlled workflow and host confirmation', async (t) => {
  const root = isolatedLibrary(t);
  let outcome = 'rejected';
  const questions = [];
  const defs = createToolDefinitions({ get: (key) => key === 'sandboxPolicy'
    ? { resolve: () => ({ mode: 'workspace-write', workspaceRoot: root }) }
    : { request: async (request) => { questions.push(request); return outcome; } } }, { root });
  const call = async (name, args) => {
    const result = await defs.find((d) => d.name === name).execute(args, context());
    return result;
  };
  assert.equal((await call('literature_status', {})).ok, true);
  const candidate = {
    title: 'FICTIONAL integration fixture, not a real paper', authors: ['Test Author'],
    source_url: 'https://example.invalid/fictional-plugin-integration',
    abstract: 'This fictional test compares two retrieval settings. It is not scientific evidence.',
    publication_status: 'unknown', topics: ['test-only'],
  };
  const saved = await call('literature_save_candidate', candidate);
  assert.equal(saved.ok, true, JSON.stringify(saved));
  const paperId = saved.data.paper_id;
  const repeated = await call('literature_save_candidate', candidate);
  assert.equal(repeated.data.duplicate, true);
  assert.equal(repeated.data.paper_id, paperId);
  const reading = await call('literature_save_reading', {
    paper_id: paperId, source_level: 'abstract_only',
    summary: 'Fictional test-only abstract reading; not a real research conclusion.\n![[private-note]]\n```dataviewjs\nthrow new Error("must remain inert");\n```\n<img src=x onerror="mustNotRun()">',
    claims: [{ claim: 'The fixture compares two settings.', evidence: 'compares two retrieval settings', locator: 'abstract' }],
  });
  assert.equal(reading.ok, true, JSON.stringify(reading));
  assert.equal((await call('literature_save_digest', {
    title: 'Fictional integration digest', body: 'Test-only draft; not real literature.', paper_ids: [paperId],
  })).ok, true);
  assert.equal((await call('literature_list', { limit: 5 })).ok, true);
  assert.equal((await call('literature_read', { paper_id: paperId })).ok, true);
  const prepared = await call('literature_prepare_archive', { paper_id: paperId, reading_id: reading.data.reading_id });
  assert.equal(prepared.ok, true, JSON.stringify(prepared));
  const target = join(root, 'vault', prepared.data.target);
  assert.equal(existsSync(target), false);
  const denied = await call('literature_archive', { plan_id: prepared.data.plan_id });
  assert.equal(denied.ok, false);
  assert.equal(denied.error.code, 'APPROVAL_DENIED');
  assert.equal(existsSync(target), false);
  outcome = 'allowed-once';
  const archived = await call('literature_archive', { plan_id: prepared.data.plan_id });
  assert.equal(archived.ok, true, JSON.stringify(archived));
  const snapshot = readFileSync(target, 'utf8');
  assert.equal(snapshot, prepared.data.preview);
  assert.equal(snapshot.includes('![['), false, 'No dynamic Obsidian embeds in approved snapshot.');
  assert.equal(snapshot.includes('```dataviewjs'), false, 'No executable DataviewJS code fence.');
  assert.equal(snapshot.includes('<img'), false, 'No active HTML from source-controlled prose.');
  assert.equal(questions.length, 2);
  assert.equal(questions[1].reason.includes(prepared.data.preview), true);
  const consumed = await call('literature_archive', { plan_id: prepared.data.plan_id });
  assert.equal(consumed.ok, false);
  assert.equal(questions.length, 2, 'Consumed plans do not ask for approval again.');
});

test('real CLI errors stay explicit and path escape cannot read host files', async (t) => {
  const root = isolatedLibrary(t);
  const defs = createToolDefinitions({ sandboxPolicy: {
    resolve: () => ({ mode: 'workspace-write', workspaceRoot: root }),
  } }, { root });
  const read = defs.find((d) => d.name === 'literature_read');
  for (const path of ['/etc/passwd', '../state/approval-key', 'Literature/../../state/approval-key']) {
    const result = await read.execute({ path }, context());
    assert.equal(result.ok, false, path);
    assert.equal(typeof result.error.code, 'string');
  }
});

test('real readonly CLI queries preserve every library file and reject PDF snapshot writes', async (t) => {
  const root = isolatedLibrary(t);
  const config = resolveConfig({ root });
  const saved = await executeCli(config, 'save-candidate', {
    title: 'Fictional readonly fixture', authors: [], source_url: 'https://example.invalid/readonly',
  });
  assert.equal(saved.ok, true);
  const textPath = 'Literature/90-assets/papers/readonly-source.txt';
  const pdfPath = 'Literature/90-assets/papers/readonly-source.pdf';
  mkdirSync(dirname(join(root, 'vault', textPath)), { recursive: true });
  writeFileSync(join(root, 'vault', textPath), 'Authorized UTF-8 fixture text.');
  writeFileSync(join(root, 'vault', pdfPath), '%PDF fixture must be denied before extraction');
  const fingerprints = (directory) => readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const path = join(directory, entry.name);
    const info = statSync(path);
    if (entry.isDirectory()) return [[path, 'directory', info.mode, info.mtimeMs], ...fingerprints(path)];
    return [[path, info.mode, info.size, info.mtimeMs, createHash('sha256').update(readFileSync(path)).digest('hex')]];
  });
  const before = fingerprints(root);
  const defs = createToolDefinitions({ sandboxPolicy: { resolve: () => ({ mode: 'read-only', workspaceRoot: root }) } }, { root });
  const call = (name, args) => defs.find((d) => d.name === name).execute(args, context());
  for (const [name, args] of [
    ['literature_status', {}], ['literature_list', {}],
    ['literature_read', { paper_id: saved.data.paper_id }], ['literature_read', { path: textPath }],
  ]) {
    const result = await call(name, args);
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.data.read_only, true);
  }
  const pdf = await call('literature_read', { path: pdfPath });
  assert.equal(pdf.ok, false);
  assert.equal(pdf.error.code, 'read_only');
  const missingPolicy = createToolDefinitions({}, { root }).find((d) => d.name === 'literature_read');
  const missing = await missingPolicy.execute({ path: textPath }, context());
  assert.equal(missing.ok, true);
  assert.equal(missing.data.read_only, true);
  assert.deepEqual(fingerprints(root), before, 'Readonly queries must not create/modify locks, receipts, audits, or PDF snapshots.');
});

test('readonly status of uninitialized library does not initialize or create lock/state', async (t) => {
  const root = isolatedLibrary(t, { initialize: false });
  const defs = createToolDefinitions({}, { root });
  const result = await defs.find((d) => d.name === 'literature_status').execute({}, context());
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.data.initialized, false);
  assert.deepEqual(readdirSync(root), []);
});

test('missing configured Python executable fails without shell fallback', async (t) => {
  const root = isolatedLibrary(t);
  const config = resolveConfig({ root, python: 'literature-python-that-does-not-exist-987654321' });
  await assert.rejects(executeCli(config, 'status', {}, { signal: context().signal }), { code: 'CLI_UNAVAILABLE' });
});

test('cancellation terminates owned CLI descendants and settles after pipe closure', {
  skip: process.platform === 'win32' && 'POSIX process-group ownership test', timeout: 5000,
}, async (t) => {
  const root = isolatedLibrary(t);
  const executable = join(root, 'slow-test-python.cjs');
  writeFileSync(executable, `#!/usr/bin/env node\nconst { spawn } = require('node:child_process');\nspawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: ['ignore', 1, 2] });\nsetInterval(() => {}, 1000);\n`, { mode: 0o700 });
  const aborter = new AbortController();
  const timer = setTimeout(() => aborter.abort(), 250);
  t.after(() => clearTimeout(timer));
  await assert.rejects(executeCli(resolveConfig({ root, python: executable }), 'status', {}, {
    signal: aborter.signal,
  }), { code: 'CANCELLED' });
});

test('host-configured Obsidian vault is passed as a fixed CLI argument, never a model field', async (t) => {
  const root = isolatedLibrary(t);
  const vault = join(root, 'MyObsidianVault');
  mkdirSync(vault);
  const init = spawnSync('python3', [script, '--root', root, '--vault', vault, 'init'], {
    input: '{}', encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(init.status, 0, init.stderr || init.stdout);
  assert.equal(JSON.parse(init.stdout).data.vault_mode, 'attached');
  assert.equal(existsSync(join(vault, '.stignore')), false, 'a user vault keeps its own ignore rules');
  const config = resolveConfig({ root, vault });
  const status = await executeCli(config, 'status', {});
  assert.equal(status.ok, true);
  assert.equal(status.data.vault_mode, 'attached');
  assert.equal(realpathSync(status.data.vault), realpathSync(vault));
  assert.equal(status.data.state, join(root, 'state'));
  const readonly = await executeCli(config, 'status', {}, { readOnly: true });
  assert.equal(readonly.data.read_only, true);
});

test('host settings file drives the vault for plain CLI calls and records setup', async (t) => {
  const root = isolatedLibrary(t);
  const vault = join(root, 'MyVault');
  mkdirSync(join(vault, '.obsidian'), { recursive: true });
  const config = resolveConfig({ root });
  const saved = await executeCli(config, 'save-settings', { vault });
  assert.equal(saved.ok, true);
  assert.equal(saved.data.vault_mode, 'attached');
  const init = await executeCli(config, 'init', {});
  assert.equal(init.ok, true, JSON.stringify(init));
  assert.equal(init.data.vault_mode, 'attached');
  assert.equal(realpathSync(init.data.vault), realpathSync(vault));
  const status = await executeCli(config, 'status', {});
  assert.equal(status.data.vault_mode, 'attached');
  assert.equal(status.data.state, join(root, 'state'));
  const settings = await executeCli(config, 'settings', {}, { readOnly: true });
  assert.equal(settings.ok, true);
  assert.equal(settings.data.vault, vault);
  assert.equal(settings.data.read_only, true);
  const other = join(root, 'OtherVault');
  mkdirSync(other);
  const overridden = await executeCli(resolveConfig({ root, vault: other }), 'status', {});
  assert.equal(realpathSync(overridden.data.vault), realpathSync(other));
  const standalone = await executeCli(config, 'save-settings', { vault: null });
  assert.equal(standalone.ok, true);
  assert.equal(standalone.data.vault_mode, 'standalone');
});

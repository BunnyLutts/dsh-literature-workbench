import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync,
  realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createWorkbenchService, createCommand } from '../ui.js';
import { TOOL_SPECS } from '../schemas.js';

// These are FICTIONAL fixtures, never real research. All business operations use
// createCommand -> createWorkbenchService -> native definitions -> fixed Python
// CLI. No runCli seam, network, server, profile, preset, or live vault is used.
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const candidate = (suffix = 'primary') => ({
  title: `FICTIONAL tmp-flow ${suffix}; not real literature`, authors: ['Fixture Author'],
  year: 2025, source_url: `https://example.invalid/literature-tmp-flow/${suffix}`,
  abstract: 'This fictional fixture compares two retrieval settings. It is not scientific evidence.',
  publication_status: 'unknown', topics: ['test-only'],
});
const descriptor = (project_id) => ({ project_id, name: `FICTIONAL ${project_id}`,
  research_question: 'A fictional test-only question; not a real research request.',
  keywords: ['test-only'], exclusions: ['real literature'],
});

// Includes directory metadata and every file's bytes/mode/mtime/ctime; excludes
// atime because a legitimate read may update it. Does not follow symlinks.
function fingerprint(directory, base = directory) {
  if (!existsSync(directory)) return [['absent', relative(base, directory)]];
  const info = lstatSync(directory);
  const row = [relative(base, directory), info.mode, info.size, info.mtimeMs, info.ctimeMs];
  if (info.isDirectory()) return [row, ...readdirSync(directory).sort().flatMap(name => fingerprint(join(directory, name), base))];
  assert.equal(info.isSymbolicLink(), false, 'Fingerprint fixtures contain no symlinks.');
  return [[...row, sha256(readFileSync(directory))]];
}

function isolated(t) {
  const base = mkdtempSync('/tmp/literature-plugin-e2e-');
  assert.equal(realpathSync(base), base);
  assert.equal(dirname(base), '/tmp');
  assert.match(base, /^\/tmp\/literature-plugin-e2e-[A-Za-z0-9]+$/);
  t.after(() => {
    // Verify the exact, uniquely owned absolute deletion target immediately first.
    assert.equal(realpathSync(base), base);
    assert.equal(dirname(base), '/tmp');
    assert.match(base, /^\/tmp\/literature-plugin-e2e-[A-Za-z0-9]+$/);
    assert.equal(lstatSync(base).isDirectory(), true);
    rmSync(base, { recursive: true });
    assert.equal(existsSync(base), false);
    t.diagnostic(`cleanup verified: ${base}`);
  });
  const root = join(base, 'missing', 'parents', 'library');
  const events = [{ type: 'turn/start', data: { turn: 1 } }];
  const session = { header: { cwd: base }, get seq() { return events.length; },
    eventAt: seq => events[seq], append: (type, data) => { events.push({ type, data }); } };
  const agent = { session };
  const requests = [];
  const simulatedApproval = {
    // Explicit unit-test approval double, NOT a human decision or live runtime.
    outcome: 'rejected',
    request: async request => { requests.push(request); return simulatedApproval.outcome; },
  };
  const policy = { mode: 'workspace-write', workspaceRoot: base };
  const ctx = { get: key => ({ sandboxPolicy: { resolve: () => ({ ...policy }) }, approval: simulatedApproval })[key] };
  const service = createWorkbenchService(ctx, { root });
  return { base, root, vault: join(root, 'vault'), agent, events, requests, simulatedApproval, policy, service };
}

// Real installed host service is used ONLY for policy=never. No actual answerer
// is registered or automated. DSH_PNPM_ROOT is opt-in, matching host.test.js.
async function realNeverContext(t, policy) {
  const packages = process.env.DSH_PNPM_ROOT;
  if (!packages) {
    t.diagnostic('Actual ApprovalService unavailable (DSH_PNPM_ROOT unset); ordinary reject fixture used, NOT actual runtime approval coverage.');
    return null;
  }
  const entry = readdirSync(packages).find(name => name.startsWith('@deepseek-ai+dsh-user-approval@'));
  assert.ok(entry, 'DSH_PNPM_ROOT must contain the installed approval package.');
  const file = join(packages, entry, 'node_modules/@deepseek-ai/dsh-user-approval/lib/index.js');
  const require = createRequire(file);
  const { Context } = await import(pathToFileURL(require.resolve('@deepseek-ai/cordis')).href);
  const { ApprovalService } = await import(pathToFileURL(file).href);
  const ctx = new Context();
  ctx.provide('systemPrompt', { context: () => () => {}, getContextOrder: () => 0 });
  new ApprovalService(ctx, { policy: 'never' });
  ctx.provide('sandboxPolicy', { resolve: () => ({ ...policy }) });
  // A tripwire, not an answerer: never policy must not dispatch this event.
  const removeTripwire = ctx.on('approval/request', () => assert.fail('policy=never must not dispatch an approval answerer'));
  t.after(removeTripwire);
  t.diagnostic('Actual installed ApprovalService(policy=never); audit session is an in-memory fixture, no TTY/UI or live session.');
  return ctx;
}

test('tmp-only real Python CLI + application command comprehensive 13-action flow', { timeout: 120000 }, async t => {
  const f = isolated(t);
  const coverage = new Set();
  const successfulActions = new Set();
  let calls = 0;
  let stages = 0;
  const command = createCommand(f.service);
  const invoke = async (action, args = {}, selectedCommand = command, rawInput = undefined) => {
    calls++;
    if (TOOL_SPECS.some(spec => spec.action === action)) coverage.add(action);
    const rendered = await selectedCommand.handler({ agent: f.agent, commandId: `tmp-flow-${calls}`,
      signal: new AbortController().signal, rawInput: rawInput ?? `${action} ${JSON.stringify(args)}` });
    const value = JSON.parse(rendered.text);
    assert.equal(rendered.kind, value.ok ? 'success' : 'error', JSON.stringify(rendered));
    if (value.ok && coverage.has(action)) successfulActions.add(action);
    return value;
  };
  const ok = async (action, args, selectedCommand) => {
    const value = await invoke(action, args, selectedCommand);
    assert.equal(value.ok, true, `${action}: ${JSON.stringify(value)}`);
    return value.data;
  };
  const error = async (action, args, code, selectedCommand) => {
    const value = await invoke(action, args, selectedCommand);
    assert.equal(value.ok, false, `${action}: ${JSON.stringify(value)}`);
    assert.equal(value.error.code, code, JSON.stringify(value));
    assert.equal(typeof value.error.message, 'string');
    return value;
  };
  const stage = async (label, body) => t.test(label, async sub => { await body(sub); stages++; });
  let paper, other, alpha, revised, metadata, abstract, full, plan, exported;
  const sourcePath = 'Literature/90-assets/papers/fictional-tmp-source.txt';
  const source = 'Section 1\nFICTIONAL source, not real literature.\nSection 2\nThe fictional fixture compares two retrieval settings.\n中文😀🧪é尾\n';
  let personal, topic;

  await stage('fresh status does not create deeply absent root or any other file', async () => {
    const before = fingerprint(f.base);
    const status = await ok('status');
    assert.equal(status.initialized, false);
    assert.equal(status.root, f.root);
    assert.equal(existsSync(f.root), false);
    assert.deepEqual(fingerprint(f.base), before);
    assert.equal(command.recordInput, false);
  });

  await stage('setup current initializes without approval; fixtures stay inside owned tmp', async () => {
    const setup = await ok('setup');
    assert.equal(setup.initialized, true);
    assert.equal(setup.approval, 'unchanged');
    assert.equal(setup.vault_mode, 'standalone');
    assert.equal(f.requests.length, 0);
    assert.equal((await ok('setup')).approval, 'unchanged');
    personal = join(f.vault, 'Personal', 'my-ideas.md');
    topic = join(f.vault, 'Literature', '30-topics', 'personal-topic.md');
    mkdirSync(dirname(personal), { recursive: true });
    mkdirSync(dirname(topic), { recursive: true });
    writeFileSync(personal, 'PERSONAL fixture must never change 中文😀\n');
    writeFileSync(topic, 'PERSONAL topic fixture must never change.\n');
    mkdirSync(dirname(join(f.vault, sourcePath)), { recursive: true });
    writeFileSync(join(f.vault, sourcePath), source);
  });

  await stage('candidate identity deduplicates; schema, semantic and Python validation fail explicitly', async () => {
    paper = await ok('save-candidate', candidate());
    assert.match(paper.paper_id, /^p-[a-f0-9]+$/);
    const original = readFileSync(join(f.vault, paper.path));
    const duplicate = await ok('save-candidate', candidate());
    assert.equal(duplicate.duplicate, true);
    assert.equal(duplicate.paper_id, paper.paper_id);
    assert.deepEqual(readFileSync(join(f.vault, paper.path)), original);
    other = await ok('save-candidate', candidate('unarchived'));
    await error('save-candidate', { ...candidate(), root: f.base }, 'INVALID_ARGUMENT');
    await error('save-candidate', { title: 'invalid', authors: [] }, 'INVALID_ARGUMENT');
    await error('save-candidate', { ...candidate(), year: 1600 }, 'invalid_input');
    await error('save-candidate', { ...candidate(), source_url: 'file:///etc/passwd' }, 'invalid_input');
    assert.equal((await ok('list', { status: 'inbox' })).total, 2);
    await error('list', { limit: 101 }, 'INVALID_ARGUMENT');
    await error('status', { shell: 'not allowed' }, 'INVALID_ARGUMENT');
    const malformed = await invoke('status', {}, command, 'status {');
    assert.equal(malformed.error.code, 'INVALID_ARGUMENT');
    for (const action of ['init', 'inspect-plan', 'save-settings']) await error(action, {}, 'INVALID_ACTION');
  });

  await stage('projects are versioned, idempotent and explicitly linked with isolated filters', async () => {
    alpha = await ok('save-project', descriptor('alpha'));
    const priorBytes = readFileSync(join(f.vault, alpha.path));
    assert.equal((await ok('save-project', descriptor('alpha'))).revision_id, alpha.revision_id);
    await ok('save-project', descriptor('beta'));
    assert.equal((await ok('list', { project_id: 'alpha' })).total, 0);
    const linkArgs = { project_id: 'alpha', paper_id: paper.paper_id, relation: 'baseline', relevance_reason: 'alpha-unique-relevance-fixture' };
    const link = await ok('link-project', linkArgs);
    assert.equal(link.project_revision_id, alpha.revision_id);
    assert.equal((await ok('link-project', linkArgs)).duplicate, true);
    await ok('link-project', { ...linkArgs, project_id: 'beta', relevance_reason: 'beta-unique-relevance-fixture' });
    revised = await ok('save-project', { ...descriptor('alpha'), research_question: 'A revised fictional test-only question.' });
    assert.notEqual(revised.revision_id, alpha.revision_id);
    assert.equal((await ok('save-project', descriptor('alpha'))).duplicate, true);
    const project = await ok('read', { project_id: 'alpha' });
    assert.equal(project.project.revision_id, revised.revision_id, 'Resubmitting an old revision must not roll back latest.');
    assert.equal(project.revision_total, 2);
    assert.equal(project.link_total, 1);
    assert.deepEqual(project.paper_ids, [paper.paper_id]);
    assert.equal((await ok('list-projects', { query: 'alpha', limit: 1 })).total, 1);
    assert.equal((await ok('list-projects')).total, 2);
    assert.equal((await ok('list', { project_id: 'alpha', query: 'alpha-unique-relevance-fixture' })).total, 1);
    assert.equal((await ok('list', { project_id: 'alpha', query: 'beta-unique-relevance-fixture' })).total, 0);
    assert.deepEqual(readFileSync(join(f.vault, alpha.path)), priorBytes);
    await error('save-project', descriptor('INVALID'), 'INVALID_ARGUMENT');
  });

  await stage('metadata placeholder and abstract evidence are strictly source-bounded', async () => {
    const base = { paper_id: paper.paper_id, source_level: 'metadata_only', summary: 'Not assessable from metadata only.' };
    metadata = await ok('save-reading', base);
    assert.equal((await ok('save-reading', base)).duplicate, true);
    await error('save-reading', { ...base, summary: 'Invented metadata analysis' }, 'unsupported_scope');
    await error('save-reading', { ...base, methods: 'Invented methods' }, 'unsupported_scope');
    await error('save-reading', { ...base, claims: [{ claim: 'Invented', evidence: 'fixture', locator: 'abstract' }] }, 'unsupported_claim');
    const readingArgs = { paper_id: paper.paper_id, project_id: 'alpha', source_level: 'abstract_only',
      summary: 'FICTIONAL source-bounded summary; not research.\n![[personal]]\n```dataviewjs\nunsafe\n```\n<img src=x>',
      claims: [{ claim: 'The fictional source compares settings.', evidence: 'compares two retrieval settings', locator: 'abstract' }] };
    abstract = await ok('save-reading', readingArgs);
    await error('save-reading', { ...readingArgs, claims: [{ claim: 'Invented', evidence: 'not present in supplied source', locator: 'abstract' }] }, 'unsupported_evidence');
    await error('save-reading', { ...readingArgs, claims: [{ ...readingArgs.claims[0], locator: 'Section 2' }] }, 'invalid_locator');
    const record = await ok('read', { path: abstract.path.replace(/\.md$/, '.json') });
    assert.equal(JSON.parse(record.text).project_revision_id, revised.revision_id);
  });

  await stage('full_text reads an actual tmp-only source and validates quotes plus numbered anchors', async () => {
    const args = { paper_id: paper.paper_id, project_id: 'beta', source_level: 'full_text', source_ref: sourcePath,
      summary: 'FICTIONAL text fixture only; no real scientific conclusion.',
      claims: [{ claim: 'The fictional text compares settings.', evidence: 'fictional fixture compares two retrieval settings', locator: 'Section 2' }] };
    full = await ok('save-reading', args);
    const record = JSON.parse((await ok('read', { path: full.path.replace(/\.md$/, '.json') })).text);
    assert.equal(record.source_sha256, sha256(source));
    assert.equal(record.source_ref, sourcePath);
    await error('save-reading', { ...args, source_ref: '' }, 'missing_source');
    await error('save-reading', { ...args, claims: [{ ...args.claims[0], locator: 'Section 99' }] }, 'invalid_locator');
    await error('save-reading', { ...args, claims: [{ ...args.claims[0], locator: 'page 1' }] }, 'invalid_locator');
  });

  await stage('digest remains a scoped immutable draft; paper, citation and Unicode source reads work', async () => {
    const args = { project_id: 'alpha', title: 'FICTIONAL tmp digest',
      body: 'Test-only, not real literature; abstract evidence only. https://example.invalid/source', paper_ids: [paper.paper_id] };
    const digest = await ok('save-digest', args);
    assert.equal((await ok('save-digest', args)).duplicate, true);
    const text = (await ok('read', { path: digest.path })).text;
    assert.match(text, /status: "draft"/);
    assert.ok(text.includes(revised.revision_id));
    const read = await ok('read', { paper_id: paper.paper_id });
    assert.equal(read.candidate.paper_id, paper.paper_id);
    assert.equal(read.archived_path, null);
    assert.equal(read.readings.length, 3);
    for (const field of ['citekey', 'obsidian_link', 'plain', 'bibtex', 'note']) assert.equal(typeof read.citation[field], 'string');
    assert.equal(read.citation.obsidian_link, `[[${read.citation.citekey}]]`);
    const points = Array.from(source);
    let offset = 0, reconstructed = '';
    do {
      const page = await ok('read', { path: sourcePath, offset, max_chars: 7 });
      assert.equal(page.text, points.slice(offset, offset + 7).join(''));
      assert.equal(page.total_chars, points.length);
      assert.equal(page.untrusted_content, true);
      assert.equal(page.sha256, sha256(source));
      reconstructed += page.text;
      offset = page.next_offset;
      assert.equal(page.truncated, offset !== null);
    } while (offset !== null);
    assert.equal(reconstructed, source);
    await error('read', { paper_id: paper.paper_id, offset: 1 }, 'INVALID_ARGUMENT');
    await error('read', { paper_id: paper.paper_id, path: sourcePath }, 'INVALID_ARGUMENT');
  });

  await stage('ambiguous project readings require explicit selection; plan binds the exact inert preview', async () => {
    await error('prepare-archive', { paper_id: paper.paper_id }, 'ambiguous_reading');
    plan = await ok('prepare-archive', { paper_id: paper.paper_id, reading_id: abstract.reading_id });
    assert.equal(plan.reading_id, abstract.reading_id);
    assert.equal(plan.paper_id, paper.paper_id);
    assert.equal(plan.target, `Literature/20-papers/${paper.paper_id}.md`);
    assert.equal(plan.content_sha256, sha256(plan.preview));
    assert.ok(Date.parse(plan.expires_at) > Date.now());
    assert.ok(plan.preview.includes('reading_project_id: "alpha"'));
    assert.equal(plan.preview.includes('![['), false);
    assert.equal(plan.preview.includes('```dataviewjs'), false);
    assert.equal(plan.preview.includes('<img'), false);
    assert.equal(existsSync(join(f.vault, plan.target)), false);
    assert.equal((await ok('list', { status: 'archived' })).total, 0);
  });

  await stage('archive DENIAL uses actual ApprovalService never when supplied; no archive target', async sub => {
    const realCtx = await realNeverContext(sub, f.policy);
    const denyingCommand = realCtx ? createCommand(createWorkbenchService(realCtx, { root: f.root })) : command;
    const requestsBefore = f.requests.length;
    await error('archive', { plan_id: plan.plan_id }, 'APPROVAL_DENIED', denyingCommand);
    assert.equal(existsSync(join(f.vault, plan.target)), false);
    if (realCtx) {
      assert.equal(f.requests.length, requestsBefore, 'Actual denial never reaches the approval double.');
      assert.deepEqual(f.events.slice(-2).map(event => event.type), ['approval/asked', 'approval/decided']);
      assert.equal(f.events.at(-1).data.outcome, 'rejected');
    } else assert.equal(f.requests.at(-1).toolName, 'literature_archive');
    await error('archive', { plan_id: plan.plan_id, hostApproved: true }, 'INVALID_ARGUMENT');
  });

  await stage('archive SUCCESS SIMULATION uses explicitly labeled approval test double only', async sub => {
    sub.diagnostic('SIMULATION ONLY: successful archive authorization comes from unit-test approval double, not actual human/runtime approval.');
    f.simulatedApproval.outcome = 'allowed-once';
    const archived = await ok('archive', { plan_id: plan.plan_id });
    assert.equal(archived.paper_id, paper.paper_id);
    const target = join(f.vault, plan.target);
    assert.equal(readFileSync(target, 'utf8'), plan.preview);
    const reason = f.requests.at(-1).reason;
    assert.ok(reason.includes(`SHA-256: ${sha256(plan.preview)}`));
    assert.ok(reason.includes(`----- BEGIN EXACT ARCHIVE PREVIEW -----\n${plan.preview}\n----- END EXACT ARCHIVE PREVIEW -----`));
    const requestCount = f.requests.length;
    await error('archive', { plan_id: plan.plan_id }, 'already_committed');
    assert.equal(f.requests.length, requestCount);
    await error('prepare-archive', { paper_id: paper.paper_id, reading_id: abstract.reading_id }, 'already_exists');
    const read = await ok('read', { paper_id: paper.paper_id });
    assert.equal(read.archived_path, plan.target);
    assert.ok(plan.preview.includes(read.citation.obsidian_link));
    assert.equal((await ok('list', { status: 'archived' })).total, 1);
    await ok('save-reading', { paper_id: paper.paper_id, source_level: 'abstract_only', summary: 'A later FICTIONAL reading must not change the approved snapshot.' });
    assert.equal(readFileSync(target, 'utf8'), plan.preview);
  });

  await stage('BibTeX export is archived-only, scoped and content-idempotent', async () => {
    await error('export-bibtex', { paper_ids: [other.paper_id] }, 'not_archived');
    exported = await ok('export-bibtex', { project_id: 'alpha' });
    assert.equal(exported.entry_count, 1);
    assert.deepEqual(exported.paper_ids, [paper.paper_id]);
    const bytes = readFileSync(join(f.vault, exported.path));
    assert.match(exported.path, /^Literature\/99-exports\/references-[a-f0-9]{20}\.bib$/);
    assert.ok(exported.path.includes(sha256(bytes).slice(0, 20)));
    const repeated = await ok('export-bibtex', { paper_ids: [paper.paper_id] });
    assert.equal(repeated.duplicate, true);
    assert.equal(repeated.path, exported.path);
    assert.equal((await ok('export-bibtex')).path, exported.path);
    const bibtex = bytes.toString('utf8');
    assert.ok(bibtex.includes(candidate().title));
    assert.equal(bibtex.includes(candidate('unarchived').title), false);
    assert.deepEqual(readFileSync(join(f.vault, exported.path)), bytes);
    await error('export-bibtex', { paper_ids: [paper.paper_id], project_id: 'alpha' }, 'INVALID_ARGUMENT');
  });

  await stage('read-only policy preserves complete fingerprints and rejects ALL nine mutating actions', async () => {
    const before = fingerprint(f.base);
    const requestsBefore = f.requests.length;
    f.policy.mode = 'read-only';
    for (const [action, args] of [['status', {}], ['list', {}], ['list-projects', {}],
      ['read', { paper_id: paper.paper_id }], ['read', { project_id: 'alpha' }], ['read', { path: sourcePath }]]) {
      assert.equal((await ok(action, args)).read_only, true);
    }
    const mutations = new Map([
      ['setup', {}], ['save-candidate', candidate('denied')], ['save-project', descriptor('gamma')],
      ['link-project', { project_id: 'alpha', paper_id: paper.paper_id, relevance_reason: 'denied' }],
      ['save-reading', { paper_id: paper.paper_id, source_level: 'metadata_only', summary: 'Not assessable from metadata only.' }],
      ['save-digest', { title: 'denied', body: 'denied' }],
      ['prepare-archive', { paper_id: other.paper_id }], ['archive', { plan_id: plan.plan_id }], ['export-bibtex', {}],
    ]);
    const readonlyActions = new Set(['status', 'list', 'list-projects', 'read']);
    assert.deepEqual([...mutations.keys()].sort(), TOOL_SPECS.map(spec => spec.action).filter(action => !readonlyActions.has(action)).sort());
    for (const [action, args] of mutations) await error(action, args, 'FS_SANDBOX_DENIED');
    assert.equal(f.requests.length, requestsBefore, 'Readonly denial happens before any approval.');
    assert.deepEqual(fingerprint(f.base), before, 'No state/audit/lock/receipt/settings/vault change, including metadata.');
    f.policy.mode = 'workspace-write';
  });

  await stage('missing vault and path escapes fail; fake personal notes remain untouched', async () => {
    const requestsBefore = f.requests.length;
    await error('setup', { vault: join(f.base, 'missing-vault') }, 'VAULT_NOT_FOUND');
    assert.equal(existsSync(join(f.base, 'missing-vault')), false);
    assert.equal(f.requests.length, requestsBefore);
    for (const path of ['/etc/passwd', '../state/approval.key', 'Literature/../../state/approval.key']) {
      await error('read', { path }, 'unsafe_path');
    }
    const symlink = join(f.vault, 'Literature', '90-assets', 'papers', 'escape.txt');
    symlinkSync(personal, symlink);
    await error('read', { path: 'Literature/90-assets/papers/escape.txt' }, 'unsafe_path');
    assert.equal(readFileSync(personal, 'utf8'), 'PERSONAL fixture must never change 中文😀\n');
    assert.equal(readFileSync(topic, 'utf8'), 'PERSONAL topic fixture must never change.\n');
  });

  await stage('vault attach/revert SIMULATION is separately isolated; original notes and ignore rules survive', async sub => {
    sub.diagnostic('SIMULATION ONLY: vault configuration approvals use the labeled unit-test double under a separate tmp root.');
    const v = isolated(sub);
    // Both roots are descendants of v.base; not even the main test library changes.
    const attached = join(v.base, 'FakeObsidianVault');
    mkdirSync(join(attached, '.obsidian'), { recursive: true });
    const note = join(attached, 'personal.md');
    const ignore = join(attached, '.stignore');
    writeFileSync(note, 'PERSONAL attached fixture unchanged.\n');
    writeFileSync(ignore, 'custom personal ignore rule\n');
    const c = createCommand(v.service);
    const call = async args => {
      const rendered = await c.handler({ agent: v.agent, commandId: 'tmp-vault-simulation', rawInput: `setup ${JSON.stringify(args)}`,
        signal: new AbortController().signal });
      return JSON.parse(rendered.text);
    };
    const denied = await call({ vault: attached });
    assert.equal(denied.error.code, 'APPROVAL_DENIED');
    assert.equal(existsSync(join(v.root, 'settings.json')), false);
    v.simulatedApproval.outcome = 'allowed-once';
    const result = await call({ vault: attached });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.data.vault_mode, 'attached');
    assert.equal(result.data.vault, attached);
    assert.equal(result.data.obsidian_vault_detected, true);
    assert.ok(v.requests.at(-1).reason.includes(attached));
    const settings = join(v.root, 'settings.json');
    assert.equal(JSON.parse(readFileSync(settings)).vault, attached);
    assert.equal(lstatSync(settings).mode & 0o777, 0o600);
    const initialized = await call({});
    assert.equal(initialized.ok, true);
    assert.equal(initialized.data.approval, 'unchanged');
    const reverted = await call({ standalone: true });
    assert.equal(reverted.ok, true, JSON.stringify(reverted));
    assert.equal(reverted.data.vault_mode, 'standalone');
    assert.equal(reverted.data.vault, v.vault);
    assert.equal(JSON.parse(readFileSync(settings)).vault, null);
    assert.equal(readFileSync(note, 'utf8'), 'PERSONAL attached fixture unchanged.\n');
    assert.equal(readFileSync(ignore, 'utf8'), 'custom personal ignore rule\n');
    assert.equal(readFileSync(personal, 'utf8'), 'PERSONAL fixture must never change 中文😀\n');
    assert.equal(readFileSync(topic, 'utf8'), 'PERSONAL topic fixture must never change.\n');
  });

  await stage('aggregate action coverage equals the exact 13 public TOOL_SPECS', async () => {
    const expected = TOOL_SPECS.map(spec => spec.action).sort();
    assert.equal(expected.length, 13);
    assert.equal(coverage.size, 13);
    assert.deepEqual([...coverage].sort(), expected);
    assert.deepEqual([...successfulActions].sort(), expected);
    const status = await ok('status');
    assert.equal(status.candidate_count, 2);
    assert.equal(status.archived_count, 1);
    assert.equal(status.project_count, 2);
    t.diagnostic(`AGGREGATE: ${stages + 1}/15 stage assertion bodies completed (runner totals include hooks); ${calls} main-library command invocations; 13/13 actions exercised successfully; all 9 mutation actions rejected readonly. Archive success and vault attach/revert are TEST-DOUBLE SIMULATIONS ONLY.`);
    t.diagnostic(`ACTION COVERAGE: ${[...coverage].sort().join(', ')}`);
  });
});

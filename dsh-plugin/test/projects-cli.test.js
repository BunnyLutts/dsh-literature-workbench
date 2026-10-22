import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createToolDefinitions } from '../index.js';

const validation = fileURLToPath(new URL('../.validation/', import.meta.url)).replace(/\/$/, '');
const script = fileURLToPath(new URL('../../bin/literature.py', import.meta.url));
function fixture(t) {
  mkdirSync(validation, { recursive: true });
  const temporary = mkdtempSync(join(validation, 'projects-cli-'));
  const root = join(temporary, 'shared-library');
  const beta = join(temporary, 'code-workspace-beta');
  mkdirSync(root);
  mkdirSync(beta);
  const initialized = spawnSync('python3', [script, '--root', root, 'init'], {
    input: '{}', encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(initialized.status, 0, initialized.stderr || initialized.stdout);
  assert.equal(JSON.parse(initialized.stdout).ok, true);
  t.after(() => {
    assert.equal(realpathSync(temporary), temporary);
    assert.equal(dirname(temporary), validation);
    assert.match(temporary.slice(validation.length + 1), /^projects-cli-/);
    rmSync(temporary, { recursive: true });
  });
  const tools = (workspace) => {
    const defs = createToolDefinitions({ sandboxPolicy: { resolve: () => ({ mode: 'workspace-write', workspaceRoot: workspace }) } }, { root });
    return (name, args = {}) => defs.find((tool) => tool.name === name).execute(args, {
      agent: { session: { header: { cwd: workspace } } }, callId: 'project-real-cli', signal: new AbortController().signal,
    });
  };
  return { root, beta, call: tools(root), reader: tools(beta) };
}
const descriptor = (project_id) => ({
  project_id, name: `Fictional ${project_id} project`,
  research_question: `Fictional ${project_id} integration question, not a real research request.`,
  keywords: ['test-only'], exclusions: ['real literature'],
});
const paper = {
  title: 'FICTIONAL shared-project integration fixture, not a real paper', authors: ['Test Author'],
  source_url: 'https://example.invalid/fictional-project-plugin-test',
  abstract: 'This fictional fixture compares two retrieval configurations. It is not scientific evidence.',
  publication_status: 'unknown',
};
const fingerprints = (directory) => readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
  const path = join(directory, entry.name);
  const info = statSync(path);
  if (entry.isDirectory()) return [[path, 'directory', info.mode, info.mtimeMs], ...fingerprints(path)];
  return [[path, info.mode, info.size, info.mtimeMs, createHash('sha256').update(readFileSync(path)).digest('hex')]];
});

async function success(call, name, args) {
  const result = await call(name, args);
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.data;
}

test('real project CLI keeps paper identity global and project revisions/associations immutable', async (t) => {
  const { root, call } = fixture(t);
  assert.equal(existsSync(join(root, 'vault/Literature/10-raw/projects')), false, 'New project directories remain lazy for existing libraries.');
  const alpha = await success(call, 'literature_save_project', descriptor('alpha'));
  assert.match(alpha.revision_id, /^project-[a-f0-9]{20}$/);
  const oldProject = readFileSync(join(root, 'vault', alpha.path));
  const duplicate = await success(call, 'literature_save_project', descriptor('alpha'));
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.revision_id, alpha.revision_id);
  await success(call, 'literature_save_project', descriptor('beta'));
  const candidate = await success(call, 'literature_save_candidate', paper);
  const originalCandidate = readFileSync(join(root, 'vault', candidate.path));
  const repeated = await success(call, 'literature_save_candidate', paper);
  assert.equal(repeated.duplicate, true);
  assert.equal(repeated.paper_id, candidate.paper_id);
  assert.equal((await success(call, 'literature_list', { project_id: 'alpha' })).total, 0, 'Deduplication does not silently link projects.');
  const linkArgs = { project_id: 'alpha', paper_id: candidate.paper_id, relation: 'baseline', relevance_reason: 'Fictional baseline relevance for alpha.' };
  const originalLink = await success(call, 'literature_link_project', linkArgs);
  assert.equal(originalLink.project_revision_id, alpha.revision_id);
  assert.equal((await success(call, 'literature_link_project', linkArgs)).duplicate, true);
  await success(call, 'literature_link_project', { project_id: 'beta', paper_id: candidate.paper_id, relation: 'method', relevance_reason: 'A separate fictional relevance observation for beta.' });
  for (const project_id of ['alpha', 'beta']) {
    const listing = await success(call, 'literature_list', { project_id });
    assert.equal(listing.total, 1);
    assert.equal(listing.papers[0].paper_id, candidate.paper_id);
  }
  const updated = await success(call, 'literature_save_project', { ...descriptor('alpha'), research_question: 'A revised fictional alpha question.' });
  assert.notEqual(updated.revision_id, alpha.revision_id);
  const observed = await success(call, 'literature_link_project', { ...linkArgs, relevance_reason: 'New fictional alpha relevance observation after project revision.' });
  assert.equal(observed.project_revision_id, updated.revision_id);
  assert.notEqual(observed.link_id, originalLink.link_id);
  const project = await success(call, 'literature_read', { project_id: 'alpha' });
  assert.equal(project.project.revision_id, updated.revision_id);
  assert.equal(project.revision_total, 2);
  assert.equal(project.link_total, 2);
  assert.deepEqual(project.paper_ids, [candidate.paper_id]);
  assert.equal(project.project_links.some((link) => link.project_revision_id === alpha.revision_id), true);
  const projects = await success(call, 'literature_list_projects', { limit: 10 });
  assert.equal(projects.total, 2);
  assert.deepEqual(projects.projects.map((value) => value.project_id), ['alpha', 'beta']);
  const reading = await success(call, 'literature_save_reading', {
    project_id: 'alpha', paper_id: candidate.paper_id, source_level: 'abstract_only',
    summary: 'Test-only source-bounded summary; not a real scientific result.',
    claims: [{ claim: 'The fixture compares two configurations.', evidence: 'compares two retrieval configurations', locator: 'abstract' }],
  });
  const readingRecord = JSON.parse(readFileSync(join(root, 'vault', reading.path.replace(/\.md$/, '.json')), 'utf8'));
  assert.equal(readingRecord.project_id, 'alpha');
  assert.equal(readingRecord.project_revision_id, updated.revision_id);
  await success(call, 'literature_save_reading', {
    project_id: 'beta', paper_id: candidate.paper_id, source_level: 'abstract_only',
    summary: 'A different fictional project-specific reading; not real literature.',
  });
  const ambiguous = await call('literature_prepare_archive', { paper_id: candidate.paper_id });
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.error.code, 'ambiguous_reading', 'Never pick latest project Beta reading automatically for project Alpha.');
  const selected = await success(call, 'literature_prepare_archive', { paper_id: candidate.paper_id, reading_id: reading.reading_id });
  assert.match(selected.preview, /reading_project_id: "alpha"/);
  const digest = await success(call, 'literature_save_digest', { project_id: 'beta', title: 'Fictional beta digest', body: 'Test-only; not real literature.', paper_ids: [candidate.paper_id] });
  const digestText = readFileSync(join(root, 'vault', digest.path), 'utf8');
  assert.match(digestText, /project_id: "beta"/);
  assert.match(digestText, /project_revision_id: "project-[a-f0-9]{20}"/);
  const status = await success(call, 'literature_status', {});
  assert.equal(status.project_count, 2);
  assert.equal(status.project_link_count, 2);
  assert.equal(status.project_link_revision_count, 3);
  assert.deepEqual(readFileSync(join(root, 'vault', candidate.path)), originalCandidate, 'Project operations never rewrite canonical paper metadata.');
  assert.deepEqual(readFileSync(join(root, 'vault', alpha.path)), oldProject, 'Old project revision remains immutable.');
});

test('different workspace queries shared project metadata and links with genuine no-write CLI mode', async (t) => {
  const { root, call, reader } = fixture(t);
  await success(call, 'literature_save_project', descriptor('alpha'));
  const candidate = await success(call, 'literature_save_candidate', paper);
  await success(call, 'literature_link_project', { project_id: 'alpha', paper_id: candidate.paper_id, relevance_reason: 'Fictional alpha relevance.' });
  const before = fingerprints(root);
  for (const [name, args] of [
    ['literature_status', {}], ['literature_list_projects', { query: 'alpha' }],
    ['literature_read', { project_id: 'alpha' }], ['literature_list', { project_id: 'alpha' }],
    ['literature_read', { paper_id: candidate.paper_id }],
  ]) {
    const result = await success(reader, name, args);
    assert.equal(result.read_only, true, name);
  }
  for (const [name, args] of [
    ['literature_save_project', descriptor('gamma')],
    ['literature_link_project', { project_id: 'alpha', paper_id: candidate.paper_id, relevance_reason: 'Must not write outside current workspace.' }],
    ['literature_save_digest', { project_id: 'alpha', title: 'Denied', body: 'Must not write.' }],
  ]) {
    const result = await reader(name, args);
    assert.equal(result.ok, false, name);
    assert.equal(result.error.code, 'FS_SANDBOX_DENIED');
  }
  assert.deepEqual(fingerprints(root), before, 'Cross-workspace metadata reads and denied writes cannot create audit/receipt/temp/lock changes.');
});

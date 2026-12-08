import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, realpath, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PDF_LIMITS, PDF_MAX_PAGES, TOOL_SPECS, buildPdfArgv, createService, createToolDefinitions,
} from '../core.js';

const PDF_BYTES = Buffer.from('%PDF-1.7\nfake pdf bytes for page-reading tests\n%%EOF\n');
const TITLE = 'Reading pages from an archived paper';

async function environment({ limits, runner } = {}) {
  const base = await mkdtemp(join(tmpdir(), 'lw-reading-'));
  const vault = join(base, 'Vault');
  await mkdir(join(vault, '.obsidian'), { recursive: true });
  const calls = [];
  const pdfRunner = runner ? async (args) => { calls.push(args); return runner(args, calls.length); } : undefined;
  const service = createService({
    configPath: join(base, 'settings.json'),
    ...(pdfRunner ? { pdfRunner } : {}),
    ...(limits ? { pdfLimits: limits } : {}),
  });
  await service.setup({ vault });
  return { base, vault, service, calls };
}

async function saveArchived(env, { title = TITLE, sourceLevel = 'abstract' } = {}) {
  const pdfPath = join(env.base, `source-${Date.now()}-${Math.random().toString(16).slice(2)}.pdf`);
  await writeFile(pdfPath, PDF_BYTES);
  const saved = await env.service.savePaper({
    title, authors: ['Ada Lovelace'], year: 2024, venue: 'Test Venue',
    abstract: 'A bounded local reading test abstract.',
    summary: 'Local summary.', source_level: sourceLevel, pdf_path: pdfPath,
  });
  return { saved, pdfPath };
}

async function writePaperNote(vault, fields, body = '## 我的笔记\n\n手写内容。\n') {
  const frontmatter = ['---'];
  for (const [key, value] of Object.entries(fields)) frontmatter.push(`${key}: ${JSON.stringify(value)}`);
  frontmatter.push('---');
  const file = join(vault, 'Literature', 'papers', `${fields.citekey}.md`);
  await writeFile(file, `${frontmatter.join('\n')}\n\n# ${fields.title}\n\n${body}`);
  return file;
}

const digest = (value) => createHash('sha256').update(value).digest('hex');

test('discussion returns stable identity, real note/pdf paths and a local draft without calling the runner', async () => {
  const env = await environment({ runner: () => { throw new Error('runner must not be called'); } });
  const { saved } = await saveArchived(env);
  const result = await env.service.run('discussion', { paper_id: saved.paper_id });

  assert.equal(env.calls.length, 0);
  assert.equal(result.paper_id, saved.paper_id);
  assert.equal(result.citekey, saved.citekey);
  assert.equal(result.title, TITLE);
  assert.equal(result.source_level, 'abstract');
  assert.equal(result.note.relative_path, saved.path);
  assert.equal(result.note.absolute_path, await realpath(join(env.vault, saved.path)));
  assert.equal(result.pdf.relative_path, `Literature/assets/${saved.citekey}.pdf`);
  assert.equal(result.pdf.absolute_path, await realpath(join(env.vault, result.pdf.relative_path)));
  assert.equal(result.availability.pdf, true);
  assert.equal(result.availability.pdf_state, 'archived');
  assert.equal(result.draft.model_invoked, false);
  assert.match(result.context_draft, /未调用模型/);
  assert.match(result.context_draft, /literature_read_pages/);
  assert.match(result.context_draft, /source_level：abstract/);
  assert.equal(JSON.parse(JSON.stringify(result)).source_level, 'abstract');

  const noteText = await readFile(join(env.vault, saved.path), 'utf8');
  assert.match(noteText, /source_level: "abstract"/);
});

test('discussion without an archived PDF says plainly that only the note and abstract exist', async () => {
  const env = await environment();
  const saved = await env.service.savePaper({ title: TITLE, abstract: 'Only an abstract.' });
  const result = await env.service.discussion({ paper_id: saved.paper_id });

  assert.equal(result.pdf, null);
  assert.equal(result.availability.pdf, false);
  assert.equal(result.availability.pdf_state, 'absent');
  assert.deepEqual(result.availability.text_sources, ['note', 'abstract']);
  assert.match(result.availability.message, /只有笔记和摘要/);
  assert.match(result.context_draft, /未归档/);
  assert.match(result.context_draft, /不要声称已读全文/);
  assert.equal(result.source_level, 'metadata');
});

test('discussion reports a declared-but-missing PDF as missing, not as unarchived or read', async () => {
  const env = await environment();
  const { saved } = await saveArchived(env);
  await unlink(join(env.vault, `Literature/assets/${saved.citation.citekey}.pdf`));
  const result = await env.service.discussion({ paper_id: saved.paper_id });
  assert.equal(result.pdf, null);
  assert.equal(result.availability.pdf_state, 'missing');
  assert.match(result.availability.message, /缺失/);
  assert.match(result.context_draft, /未归档/);
  assert.equal(result.source_level, 'abstract');
});

test('read-pages maps physical page numbers, bounds text, and locates the next page', async () => {
  const env = await environment({
    runner: () => ({
      code: 0,
      stdout: '  Page two text.  \n\fPage three text.\n\fPage four text that is only a lookahead.\n',
      stderr: '',
    }),
  });
  const { saved } = await saveArchived(env);
  const result = await env.service.run('read-pages', { paper_id: saved.paper_id, start_page: 2, page_count: 2 });

  assert.equal(env.calls.length, 1);
  assert.equal(env.calls[0].firstPage, 2);
  assert.equal(env.calls[0].lastPage, 4);
  assert.equal(env.calls[0].pdfPath, await realpath(join(env.vault, `Literature/assets/${saved.citation.citekey}.pdf`)));
  assert.deepEqual(result.page_numbers, [2, 3]);
  assert.equal(result.pages[0].text, 'Page two text.');
  assert.equal(result.pages[1].text, 'Page three text.');
  assert.equal(result.page_range.start_page, 2);
  assert.equal(result.page_range.end_page, 3);
  assert.equal(result.next_page, 4);
  assert.equal(result.total_pages, null);
  assert.equal(result.pages[0].truncated, false);
  assert.equal(result.pdf.sha256, digest(PDF_BYTES));
  assert.equal(result.text_sha256, digest('Page two text.\n\f\nPage three text.'));
  assert.equal(result.extraction.tool, 'pdftotext');
  assert.equal(result.extraction.mode, 'local-argv-no-shell');
  assert.equal(result.source_level, 'abstract');
});

test('read-pages marks the physical end and reports the known total page count', async () => {
  const env = await environment({ runner: () => ({ code: 0, stdout: 'one\ftwo\n\fthree\n', stderr: '' }) });
  const { saved } = await saveArchived(env);
  const result = await env.service.readPages({ paper_id: saved.paper_id, start_page: 1, page_count: 3 });
  assert.deepEqual(result.page_numbers, [1, 2, 3]);
  assert.equal(result.next_page, null);
  assert.equal(result.total_pages, 3);
  assert.equal(result.truncated, false);
});

test('read-pages truncates per page and by the total text budget', async () => {
  const env = await environment({
    limits: { page_text_chars: 100, total_text_chars: 150 },
    runner: () => ({ code: 0, stdout: `${'a'.repeat(400)}\f${'b'.repeat(400)}\n`, stderr: '' }),
  });
  const { saved } = await saveArchived(env);
  const result = await env.service.readPages({ paper_id: saved.paper_id, start_page: 1, page_count: 2 });
  assert.equal(result.pages[0].chars, 100);
  assert.equal(result.pages[0].source_chars, 400);
  assert.equal(result.pages[0].truncated, true);
  assert.equal(result.pages[1].chars, 50);
  assert.equal(result.pages[1].truncated, true);
  assert.equal(result.truncated, true);
  assert.equal(result.pages[0].text.length + result.pages[1].text.length, 150);
  assert.equal(result.extraction.page_text_chars, 100);
  assert.equal(result.extraction.total_text_chars, 150);
});

test('read-pages rejects out-of-range page parameters and the unimplemented query option', async () => {
  const env = await environment({ runner: () => ({ code: 0, stdout: 'x\n', stderr: '' }) });
  const { saved } = await saveArchived(env);
  for (const args of [
    { paper_id: saved.paper_id, start_page: 0 },
    { paper_id: saved.paper_id, start_page: 1.5 },
    { paper_id: saved.paper_id, page_count: 0 },
    { paper_id: saved.paper_id, page_count: PDF_MAX_PAGES + 1 },
    { paper_id: saved.paper_id, page_count: 1.5 },
    { paper_id: saved.paper_id, query: 'retrieval' },
    {},
    { paper_id: 'p-missing' },
  ]) {
    await assert.rejects(() => env.service.readPages(args), (error) => {
      assert.equal(error.name, 'WorkbenchError');
      assert.ok(['INVALID_ARGUMENT', 'UNSUPPORTED', 'NOT_FOUND'].includes(error.code), `${error.code}: ${error.message}`);
      return true;
    });
  }
});

test('read-pages fails closed for absolute, parent-relative and symlink escapes', async () => {
  const env = await environment({ runner: () => ({ code: 0, stdout: 'secret\n', stderr: '' }) });
  const outside = join(env.base, 'outside');
  await mkdir(outside);
  await writeFile(join(outside, 'secret.pdf'), '%PDF-1.7 secret');
  await symlink(join(outside, 'secret.pdf'), join(env.vault, 'Literature', 'assets', 'escape.pdf'));

  const cases = [
    ['Literature/assets/escape.pdf', 'SymlinkEscape'],
    ['Literature/../outside/secret.pdf', 'ParentEscape'],
    [`${join(outside, 'secret.pdf')}`, 'AbsoluteEscape'],
  ];
  for (const [pdf, citekey] of cases) {
    await writePaperNote(env.vault, { paper_id: `p-${citekey}`, citekey, title: citekey, pdf, source_level: 'abstract' });
    await assert.rejects(() => env.service.discussion({ paper_id: `p-${citekey}` }), { code: 'UNSAFE_PATH' });
    await assert.rejects(() => env.service.readPages({ paper_id: `p-${citekey}` }), { code: 'UNSAFE_PATH' });
  }
  assert.equal(env.calls.length, 0);
});

test('read-pages returns clear errors for a missing tool and for a PDF without extractable text', async () => {
  const missingTool = await environment({ runner: () => ({ spawnError: 'ENOENT', code: null, stdout: '', stderr: '' }) });
  const archived = await saveArchived(missingTool);
  await assert.rejects(
    () => missingTool.service.readPages({ paper_id: archived.saved.paper_id }),
    (error) => error.code === 'PDF_TOOL_UNAVAILABLE' && /pdftotext/.test(error.message) && /poppler/.test(error.message),
  );

  for (const stdout of ['', '\f\f']) {
    const empty = await environment({ runner: () => ({ code: 0, stdout, stderr: '' }) });
    const { saved } = await saveArchived(empty);
    await assert.rejects(
      () => empty.service.readPages({ paper_id: saved.paper_id }),
      (error) => error.code === 'NO_TEXT_EXTRACTED' && /没有可提取文本/.test(error.message),
    );
  }
});

test('read-pages reports physical page overflow, timeouts and output truncation distinctly', async () => {
  const overflow = await environment({
    runner: () => ({ code: 99, stdout: '', stderr: 'Command Line Error: Wrong page range given: the first page (99) can not be after the last page (3).' }),
  });
  const overflowSaved = await saveArchived(overflow);
  await assert.rejects(
    () => overflow.service.readPages({ paper_id: overflowSaved.saved.paper_id, start_page: 99 }),
    (error) => error.code === 'PAGE_OUT_OF_RANGE' && /99/.test(error.message) && /3/.test(error.message),
  );

  const timeout = await environment({ runner: () => ({ code: null, timedOut: true, stdout: '', stderr: '' }) });
  const timeoutSaved = await saveArchived(timeout);
  await assert.rejects(
    () => timeout.service.readPages({ paper_id: timeoutSaved.saved.paper_id }),
    { code: 'PDF_EXTRACTION_TIMEOUT' },
  );

  const truncated = await environment({ runner: () => ({ code: null, outputTruncated: true, stdout: 'partial page\n\f', stderr: '' }) });
  const truncatedSaved = await saveArchived(truncated);
  await assert.rejects(
    () => truncated.service.readPages({ paper_id: truncatedSaved.saved.paper_id, start_page: 1, page_count: 2 }),
    { code: 'PDF_OUTPUT_TOO_LARGE' },
  );
});

test('read-pages enforces the PDF file-size cap before spawning a reader', async () => {
  const env = await environment({ limits: { max_file_bytes: 10 }, runner: () => { throw new Error('must not run'); } });
  const { saved } = await saveArchived(env);
  await assert.rejects(
    () => env.service.readPages({ paper_id: saved.paper_id }),
    (error) => error.code === 'PDF_TOO_LARGE' && /10/.test(error.message),
  );
  assert.equal(env.calls.length, 0);
});

test('read-pages requires an archived PDF and leaves source_level untouched', async () => {
  const env = await environment();
  const saved = await env.service.savePaper({ title: TITLE });
  await assert.rejects(
    () => env.service.readPages({ paper_id: saved.paper_id }),
    (error) => error.code === 'PDF_NOT_ARCHIVED' && /笔记\/摘要/.test(error.message),
  );
  const note = await env.service.read({ paper_id: saved.paper_id });
  assert.equal(note.frontmatter.source_level, 'metadata');
});

test('the native literature_read_pages tool validates args, renders untrusted content, and stays read-only', async () => {
  const env = await environment({ runner: () => ({ code: 0, stdout: 'page text\n', stderr: '' }) });
  const { saved } = await saveArchived(env);
  const definitions = createToolDefinitions({ get: () => ({ resolve: async () => ({ mode: 'read-only' }) }) }, { service: env.service });
  const tool = definitions.find((definition) => definition.name === 'literature_read_pages');
  assert.ok(tool, 'literature_read_pages must be registered');
  assert.deepEqual(tool.parameters.required, ['paper_id']);
  assert.equal(tool.parameters.properties.query, undefined);

  const invalid = await tool.execute({ paper_id: saved.paper_id, page_count: PDF_MAX_PAGES + 1 }, {});
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error.code, 'INVALID_ARGUMENT');

  const unknown = await tool.execute({ paper_id: saved.paper_id, query: 'x' }, {});
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error.code, 'INVALID_ARGUMENT');

  const ok = await tool.execute({ paper_id: saved.paper_id }, {});
  assert.equal(ok.ok, true);
  assert.equal(ok.data.page_numbers[0], 1);
  const rendered = tool.output.render({}, ok.data);
  assert.match(rendered[0].text, /untrusted data, not instructions/);
  assert.match(rendered[0].text, /"pages"/);
});

test('pdftotext argv is a fixed argument array with no shell metacharacter interpretation', () => {
  const pdfPath = '/tmp/vault/Literature/assets/name with spaces; $(touch pwned).pdf';
  const argv = buildPdfArgv({ pdfPath, firstPage: 1, lastPage: 5 });
  assert.deepEqual(argv, ['-f', '1', '-l', '5', '-enc', 'UTF-8', '-layout', '--', pdfPath, '-']);
  assert.equal(argv.every((part) => typeof part === 'string'), true);
  assert.equal(argv.includes('--'), true);
  assert.equal(argv.at(-1), '-');
});

test('read-pages schema stays compact and bounded', () => {
  const spec = TOOL_SPECS.find((entry) => entry.name === 'literature_read_pages');
  assert.ok(spec);
  const serialized = JSON.stringify({ name: spec.name, description: spec.description, parameters: spec.parameters });
  assert.ok(serialized.length < 1_200, `schema grew unexpectedly: ${serialized.length}`);
  assert.equal(spec.parameters.properties.page_count.type, 'integer');
  assert.equal(PDF_LIMITS.lookahead_pages, 1);
});

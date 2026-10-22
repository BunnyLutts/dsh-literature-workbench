import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createService, parseFrontmatter, splitSections } from '../core.js';

async function environment() {
  const base = await mkdtemp(join(tmpdir(), 'lw-core-'));
  const vault = join(base, 'MyVault');
  await mkdir(join(vault, '.obsidian'), { recursive: true });
  const service = createService({ configPath: join(base, 'config', 'settings.json') });
  return { base, vault, service };
}

const PAPER = {
  title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
  authors: ['Patrick Lewis', 'Ethan Perez'],
  year: 2020,
  venue: 'NeurIPS',
  doi: '10.48550/arXiv.2005.11401',
  arxiv_id: '2005.11401',
  url: 'https://arxiv.org/abs/2005.11401',
  abstract: 'We introduce RAG models where the parametric memory is a pre-trained seq2seq model.',
  topics: ['RAG', '检索增强'],
  summary: '参数记忆加非参数检索记忆。',
  methods: '端到端微调。',
  limitations: '未核验实验细节。',
  relevance: '方法对照。',
  source_level: 'abstract',
};

test('status is unconfigured before setup and setup validates the vault', async () => {
  const { base, vault, service } = await environment();
  const initial = await service.status();
  assert.equal(initial.configured, false);

  await assert.rejects(() => service.setup({ vault: 'relative/path' }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.setup({ vault: join(base, 'missing') }), { code: 'VAULT_NOT_FOUND' });
  await assert.rejects(() => service.setup({ vault: '/' }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.setup({}), { code: 'NOT_CONFIGURED' });

  const created = await service.setup({ vault });
  assert.deepEqual(created.created, ['Literature/papers', 'Literature/notes', 'Literature/assets', 'Literature/exports']);
  assert.equal(created.warning, null);
  for (const name of ['papers', 'notes', 'assets', 'exports']) {
    assert.equal((await stat(join(vault, 'Literature', name))).isDirectory(), true);
  }
  const settings = JSON.parse(await readFile(join(base, 'config', 'settings.json'), 'utf8'));
  assert.equal(settings.vault, vault);
  assert.equal((await stat(join(base, 'config', 'settings.json'))).mode & 0o777, 0o600);
  assert.equal((await service.status()).paper_count, 0);
});

test('setup warns for a directory without .obsidian but still accepts it', async () => {
  const { base, service } = await environment();
  const plain = join(base, 'plain');
  await mkdir(plain, { recursive: true });
  const result = await service.setup({ vault: plain });
  assert.match(result.warning ?? '', /\.obsidian/);
});

test('savePaper creates a note with frontmatter, sections, citation and topics', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  const saved = await service.savePaper(PAPER);
  assert.equal(saved.created, true);
  assert.equal(saved.citekey, 'Lewis2020Retrieval');
  assert.equal(saved.path, 'Literature/papers/Lewis2020Retrieval.md');
  assert.equal(saved.evidence_checked, true);
  assert.equal(saved.citation.obsidian_link, '[[Lewis2020Retrieval]]');
  assert.match(saved.citation.bibtex, /eprint = \{2005\.11401\}/);

  const note = await readFile(join(vault, saved.path), 'utf8');
  const { fields, body } = parseFrontmatter(note);
  assert.equal(fields.paper_id, saved.paper_id);
  assert.deepEqual(fields.topics, ['RAG', '检索增强']);
  assert.equal(fields.status, 'summarized');
  assert.equal(fields.source_level, 'abstract');
  for (const heading of ['摘要', 'AI 总结', '方法与关键假设', '局限与适用边界', '与我研究的关系', '引用', '我的笔记']) {
    assert.equal(splitSections(body).some((section) => section.heading === heading), true, heading);
  }
  const listed = await service.list({ topic: 'RAG' });
  assert.equal(listed.total, 1);
  assert.equal(listed.papers[0].has_summary, true);
  assert.deepEqual(listed.topics.map((entry) => entry.name).sort(), ['RAG', '检索增强'].sort());
});

test('savePaper updates in place, preserves user notes and unknown sections', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  const first = await service.savePaper(PAPER);
  const notePath = join(vault, first.path);
  let text = await readFile(notePath, 'utf8');
  text = text.replace('<!-- 你的笔记写在这里；工具更新论文时不会覆盖本节。 -->', '我自己的笔记。');
  text += '\n## 自定义小节\n\n用户手写内容。\n';
  await writeFile(notePath, text);

  const second = await service.savePaper({ title: PAPER.title, venue: 'TACL', summary: '新的总结。' });
  assert.equal(second.created, false);
  assert.equal(second.citekey, first.citekey);
  const after = await readFile(notePath, 'utf8');
  assert.match(after, /我自己的笔记。/);
  assert.match(after, /用户手写内容。/);
  assert.match(after, /新的总结。/);
  assert.match(after, /10\.48550\/arXiv\.2005\.11401/);
  assert.match(after, /venue: "TACL"/);
  assert.match(after, /AI 总结/);
  const reread = await service.read({ paper_id: first.paper_id });
  assert.equal(reread.frontmatter.doi, PAPER.doi);
  assert.equal(reread.frontmatter.arxiv_id, PAPER.arxiv_id);
  assert.equal(reread.citation.citekey, first.citekey);
});

test('claims evidence must occur in the supplied abstract', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  const accepted = await service.savePaper({
    title: 'Claim test', abstract: 'The method reduces latency.',
    claims: [{ claim: '降低延迟', evidence: 'reduces latency' }],
  });
  assert.equal(accepted.evidence_checked, true);
  await assert.rejects(() => service.savePaper({
    title: 'Claim test', abstract: 'The method reduces latency.',
    claims: [{ claim: '降低延迟', evidence: 'improves accuracy' }],
  }), { code: 'EVIDENCE_NOT_FOUND' });
  const saved = await service.savePaper({
    title: 'Claim test', abstract: 'The method reduces latency.',
    claims: [{ claim: '降低延迟', evidence: 'The method reduces latency.', locator: 'abstract' }],
  });
  assert.equal(saved.evidence_checked, true);
  const text = await readFile(join(vault, saved.path), 'utf8');
  assert.match(text, /证据：The method reduces latency\./);
});

test('savePaper copies a PDF into assets and never overwrites different bytes', async () => {
  const { base, vault, service } = await environment();
  await service.setup({ vault });
  const pdf = join(base, 'paper.pdf');
  await writeFile(pdf, '%PDF-1.4 first');
  const saved = await service.savePaper({ title: 'PDF paper', authors: ['Ada Lovelace'], year: 1843, pdf_path: pdf });
  assert.equal(saved.citation.citekey, 'Lovelace1843Paper');
  assert.deepEqual(await readdir(join(vault, 'Literature', 'assets')), ['Lovelace1843Paper.pdf']);

  const again = await service.savePaper({ title: 'PDF paper', pdf_path: pdf });
  assert.equal(again.citation.citekey, saved.citation.citekey);
  await writeFile(pdf, '%PDF-1.4 second');
  const changed = await service.savePaper({ title: 'PDF paper', pdf_path: pdf });
  const assets = await readdir(join(vault, 'Literature', 'assets'));
  assert.equal(assets.length, 2);
  assert.match(changed.path, /Lovelace1843Paper\.md/);
});

test('notes are never overwritten', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  const first = await service.saveNote({ title: '专题 A', body: '内容 A', topics: ['RAG'] });
  const duplicate = await service.saveNote({ title: '专题 A', body: '内容 A', topics: ['RAG'] });
  const other = await service.saveNote({ title: '专题 A', body: '内容 B' });
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(other.duplicate, false);
  assert.notEqual(other.path, first.path);
  assert.deepEqual((await readdir(join(vault, 'Literature', 'notes'))).sort(), ['专题-A-2.md', '专题-A.md'].sort());
  assert.match(await readFile(join(vault, 'Literature', 'notes', '专题-A.md'), 'utf8'), /内容 A/);
});

test('exportBibtex filters, deduplicates and rejects unknown ids', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  const first = await service.savePaper(PAPER);
  const second = await service.savePaper({ title: 'Lost in the Middle', authors: ['Nelson F. Liu'], year: 2023, arxiv_id: '2307.03172', topics: ['long-context'] });
  const all = await service.exportBibtex({});
  assert.equal(all.entry_count, 2);
  const bib = await readFile(join(vault, all.path), 'utf8');
  assert.match(bib, /@article\{Lewis2020Retrieval,/);
  assert.match(bib, /@article\{Liu2023Lost,/);
  assert.equal((await service.exportBibtex({})).duplicate, true);
  const topic = await service.exportBibtex({ topic: 'long-context' });
  assert.equal(topic.entry_count, 1);
  assert.deepEqual(topic.paper_ids, [second.paper_id]);
  const ids = await service.exportBibtex({ paper_ids: [first.paper_id] });
  assert.equal(ids.entry_count, 1);
  await assert.rejects(() => service.exportBibtex({ paper_ids: ['p-missing'] }), { code: 'NOT_FOUND' });
  await assert.rejects(() => service.exportBibtex({ paper_ids: [first.paper_id], topic: 'RAG' }), { code: 'INVALID_ARGUMENT' });
});

test('list filters by query body, topic, status and validates limit', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  await service.savePaper({ ...PAPER });
  await service.savePaper({ title: 'Another paper', authors: ['Someone'], year: 2024, abstract: '位置敏感性分析。', topics: ['long-context'] });
  assert.equal((await service.list({ query: '位置敏感性' })).total, 1);
  assert.equal((await service.list({ topic: 'RAG' })).total, 1);
  assert.equal((await service.list({ status: 'summarized' })).total, 1);
  assert.equal((await service.list({ status: 'inbox' })).total, 1);
  assert.equal((await service.list({ limit: 1 })).papers.length, 1);
  assert.equal((await service.list({ limit: 1 })).truncated, true);
  await assert.rejects(() => service.list({ limit: 0 }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.list({ status: 'bogus' }), { code: 'INVALID_ARGUMENT' });
});

test('read selects a paper or a Literature path and refuses escapes', async () => {
  const { base, vault, service } = await environment();
  await service.setup({ vault });
  const saved = await service.savePaper(PAPER);
  const byId = await service.read({ paper_id: saved.paper_id });
  assert.equal(byId.kind, 'paper');
  assert.match(byId.body, /## AI 总结/);
  const byKey = await service.read({ citekey: saved.citekey });
  assert.equal(byKey.paper_id, saved.paper_id);
  const file = await service.read({ path: saved.path });
  assert.equal(file.kind, 'file');
  assert.match(file.text, /paper_id/);

  await assert.rejects(() => service.read({ path: '../secret.txt' }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.read({ path: '/etc/passwd' }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.read({ path: 'Literature/../outside.md' }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.read({ path: 'Literature/papers/missing.md' }), { code: 'NOT_FOUND' });
  await assert.rejects(() => service.read({}), { code: 'INVALID_ARGUMENT' });
  await writeFile(join(base, 'outside.md'), 'secret');
});

test('a corrupted settings file is reported, not overwritten', async () => {
  const { base, service } = await environment();
  await mkdir(join(base, 'config'), { recursive: true });
  await writeFile(join(base, 'config', 'settings.json'), '{not json');
  await assert.rejects(() => service.status(), { code: 'SETTINGS_INVALID' });
});

test('savePaper validates enum-like fields', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  await assert.rejects(() => service.savePaper({ title: 'x', source_level: 'rumour' }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.savePaper({ title: 'x', status: 'done' }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.savePaper({ authors: [] }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(() => service.savePaper({ title: 'x', year: 99 }), { code: 'INVALID_ARGUMENT' });
});

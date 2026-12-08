import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import {
  mkdir, mkdtemp, readFile, readdir, stat, symlink, unlink, writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createService, parseFrontmatter, splitSections } from '../core.js';
import {
  DEFAULT_PAPER_TEMPLATE, PAPER_TEMPLATE_FILENAME, PAPER_TEMPLATE_MAX_BYTES,
} from '../paper-template.js';

const RESERVED = {
  摘要: 'abstract',
  'AI 总结': 'summary',
  方法与关键假设: 'methods',
  局限与适用边界: 'limitations',
  与我研究的关系: 'relevance',
  主张与证据: 'claims',
  引用: 'citation',
  我的笔记: 'my_notes',
};

const PAPER = {
  title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
  authors: ['Patrick Lewis'],
  year: 2020,
  venue: 'NeurIPS',
  doi: '10.48550/arXiv.2005.11401',
  arxiv_id: '2005.11401',
  url: 'https://arxiv.org/abs/2005.11401',
  abstract: 'We introduce RAG models.',
  topics: ['RAG'],
  summary: '参数记忆加检索记忆。',
  methods: '端到端微调。',
  limitations: '未核验实验细节。',
  relevance: '方法对照。',
  source_level: 'abstract',
};

test('first new card in an upgraded vault creates only a missing template', async () => {
  const { service, vault } = await environment();
  await service.setup({ vault });
  await unlink(templatePath(vault));
  const saved = await service.savePaper(PAPER);
  assert.equal(saved.created, true);
  assert.equal(await readFile(templatePath(vault), 'utf8'), DEFAULT_PAPER_TEMPLATE);
  const custom = DEFAULT_PAPER_TEMPLATE.replace('# {{title}}', '# Custom {{title}}');
  await writeFile(templatePath(vault), custom);
  await service.savePaper({ ...PAPER, title: 'A different paper', doi: '', arxiv_id: '' });
  assert.equal(await readFile(templatePath(vault), 'utf8'), custom);
});

async function environment() {
  const base = await mkdtemp(join(tmpdir(), 'lw-template-int-'));
  const vault = join(base, 'Vault');
  await mkdir(join(vault, '.obsidian'), { recursive: true });
  const configPath = join(base, 'config', 'settings.json');
  const service = createService({ configPath });
  return { base, vault, configPath, service };
}

const templatePath = (vault) => join(vault, 'Literature', PAPER_TEMPLATE_FILENAME);
const papersDir = (vault) => join(vault, 'Literature', 'papers');
const assetsDir = (vault) => join(vault, 'Literature', 'assets');

function customTemplate({
  preface = '模板前言',
  order = ['AI 总结', '摘要', '方法与关键假设', '局限与适用边界', '与我研究的关系', '主张与证据', '引用', '我的笔记'],
  appendix = '附录文字。',
} = {}) {
  const blocks = order.map((heading) => `## ${heading}\n\n{{${RESERVED[heading]}}}`);
  return [
    `<!-- ${preface} -->`,
    '# {{title}}',
    '',
    '- 来源：{{venue}} / {{year}}',
    '- PDF：{{pdf}}',
    '',
    '## 自定义信息',
    '',
    '固定自定义文字。',
    '',
    blocks.join('\n\n'),
    '',
    '## 自定义附录',
    '',
    appendix,
    '',
  ].join('\n');
}

function headingsOf(body) {
  return splitSections(body).filter((section) => section.heading).map((section) => section.heading);
}

test('setup creates the vault template once and never overwrites user edits', async () => {
  const { vault, service } = await environment();
  const first = await service.setup({ vault });
  assert.equal(first.paper_template.relative_path, 'Literature/paper-template.md');
  assert.equal(first.paper_template.absolute_path, templatePath(vault));
  assert.equal(first.paper_template.exists, true);
  assert.equal(first.paper_template.created, true);
  assert.equal(await readFile(templatePath(vault), 'utf8'), DEFAULT_PAPER_TEMPLATE);

  await writeFile(templatePath(vault), '用户改过的模板，暂时无效也没关系。\n');
  const second = await service.setup({});
  assert.equal(second.paper_template.created, false);
  assert.equal(await readFile(templatePath(vault), 'utf8'), '用户改过的模板，暂时无效也没关系。\n');
});

test('saving only the reading preference neither creates the template nor touches the vault', async () => {
  const { base, vault, configPath, service } = await environment();
  await service.setup({ auto_download_read: false });
  assert.equal(existsSync(join(vault, 'Literature')), false);

  const configured = join(base, 'configured', 'settings.json');
  await mkdir(join(base, 'configured'), { recursive: true });
  await writeFile(configured, JSON.stringify({ vault }));
  const other = createService({ configPath: configured });
  const saved = await other.setup({ auto_download_read: true });
  assert.equal(saved.vault, undefined);
  assert.equal(existsSync(join(vault, 'Literature')), false);
  assert.equal(existsSync(templatePath(vault)), false);
  const status = await other.status();
  assert.equal(status.paper_template.exists, false);
  assert.equal(existsSync(templatePath(vault)), false);
});

test('status reports paper_template without writing or creating files', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  const before = await readFile(templatePath(vault), 'utf8');
  const beforeStat = await stat(templatePath(vault));

  const status = await service.status();
  assert.deepEqual(Object.keys(status.paper_template).sort(), ['absolute_path', 'exists', 'relative_path']);
  assert.equal(status.paper_template.relative_path, 'Literature/paper-template.md');
  assert.equal(status.paper_template.absolute_path, templatePath(vault));
  assert.equal(status.paper_template.exists, true);
  assert.equal(await readFile(templatePath(vault), 'utf8'), before);
  assert.equal((await stat(templatePath(vault))).mtimeMs, beforeStat.mtimeMs);

  await unlink(templatePath(vault));
  const missing = await service.status();
  assert.equal(missing.paper_template.exists, false);
  assert.equal(existsSync(templatePath(vault)), false);
});

test('a custom template shapes a newly created card, including {{pdf}} and custom preface', async () => {
  const { base, vault, service } = await environment();
  await service.setup({ vault });
  await writeFile(templatePath(vault), customTemplate());

  const pdf = join(base, 'paper.pdf');
  await writeFile(pdf, '%PDF-1.4 template test');
  const saved = await service.savePaper({ ...PAPER, pdf_path: pdf });
  const note = await readFile(join(vault, saved.path), 'utf8');
  const { fields, body } = parseFrontmatter(note);

  assert.equal(fields.paper_id, saved.paper_id, 'core still owns the frontmatter');
  assert.ok(body.trimStart().startsWith('<!-- 模板前言 -->'), 'template preface is kept');
  assert.match(body, /# Retrieval-Augmented Generation/);
  assert.match(body, /- 来源：NeurIPS \/ 2020/);
  assert.match(body, new RegExp(`- PDF：Literature/assets/${saved.citekey}\\.pdf`));
  assert.match(body, /固定自定义文字。/);
  assert.match(body, /附录文字。/);
  const headings = headingsOf(body);
  assert.ok(headings.indexOf('AI 总结') < headings.indexOf('摘要'), 'new cards follow the template order');
  for (const heading of Object.keys(RESERVED)) assert.equal(headings.filter((item) => item === heading).length, 1);
  assert.ok(body.includes('参数记忆加检索记忆。'));
});

test('later template edits do not reorder or break an existing card update', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  await writeFile(templatePath(vault), customTemplate({ preface: '创建时前言' }));
  const first = await service.savePaper(PAPER);
  const notePath = join(vault, first.path);
  const before = parseFrontmatter(await readFile(notePath, 'utf8')).body;
  const beforeHeadings = headingsOf(before);

  await writeFile(templatePath(vault), customTemplate({
    preface: '后来改的前言',
    order: ['我的笔记', '引用', '主张与证据', '与我研究的关系', '局限与适用边界', '方法与关键假设', '摘要', 'AI 总结'],
    appendix: '后来改的附录。',
  }));
  const second = await service.savePaper({ ...PAPER, summary: '更新后的总结。' });
  assert.equal(second.created, false);
  const after = parseFrontmatter(await readFile(notePath, 'utf8')).body;
  assert.ok(after.includes('<!-- 创建时前言 -->'));
  assert.ok(!after.includes('后来改的前言'));
  assert.ok(!after.includes('后来改的附录。'));
  assert.deepEqual(headingsOf(after), beforeHeadings);
  assert.ok(after.includes('更新后的总结。'));

  await writeFile(templatePath(vault), '# 缺少保留章节\n\n## 我的笔记\n\n{{my_notes}}\n');
  const third = await service.savePaper({ ...PAPER, summary: '无效模板存在时也能更新。' });
  assert.equal(third.created, false);
  assert.ok((await readFile(notePath, 'utf8')).includes('无效模板存在时也能更新。'));
});

test('automatic re-reading updates managed sections only and keeps preface, order and my notes', async () => {
  const { vault, service } = await environment();
  await service.setup({ vault });
  await writeFile(templatePath(vault), customTemplate());
  const first = await service.savePaper(PAPER);
  const notePath = join(vault, first.path);
  let text = await readFile(notePath, 'utf8');
  text = text.replace('<!-- 你的笔记写在这里；工具更新论文时不会覆盖本节。 -->', '我自己的笔记。');
  await writeFile(notePath, text);
  const before = parseFrontmatter(await readFile(notePath, 'utf8')).body;

  const updated = await service.savePaper({
    title: 'RAG 新标题',
    doi: PAPER.doi,
    summary: '精读后的新总结。',
    methods: '精读后的方法。',
    limitations: '精读后的局限。',
    source_level: 'full_text',
  });
  assert.equal(updated.created, false);
  const { body } = parseFrontmatter(await readFile(notePath, 'utf8'));
  assert.ok(body.includes('<!-- 模板前言 -->'), 'template preface survives auto-update');
  assert.ok(body.includes('固定自定义文字。'));
  assert.ok(body.includes('## 自定义附录'));
  assert.ok(body.includes('我自己的笔记。'));
  assert.deepEqual(headingsOf(body), headingsOf(before), 'section order is untouched');
  assert.ok(body.includes('精读后的新总结。'));
  assert.ok(body.includes('精读后的方法。'));
  assert.ok(body.includes('精读后的局限。'));
  assert.match(body, /^# RAG 新标题$/m, 'the first level-1 title is refreshed');
});

test('an invalid or oversized template creates no paper and copies no PDF', async () => {
  const { base, vault, service } = await environment();
  await service.setup({ vault });
  const pdf = join(base, 'paper.pdf');
  await writeFile(pdf, '%PDF-1.4 must not be copied');

  await writeFile(templatePath(vault), DEFAULT_PAPER_TEMPLATE.replace('## 摘要\n\n', ''));
  await assert.rejects(
    () => service.savePaper({ ...PAPER, pdf_path: pdf }),
    (error) => error.code === 'INVALID_PAPER_TEMPLATE' && /paper-template\.md/.test(error.message),
  );
  assert.deepEqual(await readdir(papersDir(vault)), []);
  assert.deepEqual(await readdir(assetsDir(vault)), []);
  assert.equal(existsSync(join(assetsDir(vault), 'Lewis2020Retrieval.pdf')), false);

  await writeFile(templatePath(vault), `${DEFAULT_PAPER_TEMPLATE}\n${'x'.repeat(PAPER_TEMPLATE_MAX_BYTES)}`);
  await assert.rejects(
    () => service.savePaper({ ...PAPER, pdf_path: pdf }),
    (error) => error.code === 'INVALID_PAPER_TEMPLATE' && /64 KiB/.test(error.message),
  );
  assert.deepEqual(await readdir(papersDir(vault)), []);
  assert.deepEqual(await readdir(assetsDir(vault)), []);
});

test('a template symlink that escapes Literature/ is rejected', async () => {
  const { base, vault, service } = await environment();
  await service.setup({ vault });
  const outside = join(base, 'outside-template.md');
  await writeFile(outside, DEFAULT_PAPER_TEMPLATE);
  await unlink(templatePath(vault));
  await symlink(outside, templatePath(vault));

  await assert.rejects(
    () => service.savePaper(PAPER),
    (error) => error.code === 'UNSAFE_PATH' && /paper-template\.md|模板/.test(error.message),
  );
  assert.deepEqual(await readdir(papersDir(vault)), []);
  assert.equal(await readFile(outside, 'utf8'), DEFAULT_PAPER_TEMPLATE);
});
